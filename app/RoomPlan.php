<?php
declare(strict_types=1);

final class RoomPlan
{
    private static function check(bool $ok,string $message='Confira as medidas da planta.'): void
    {
        if (!$ok) throw new InvalidArgumentException($message);
    }

    private static function decode(mixed $raw): array
    {
        self::check(is_string($raw) && strlen($raw)<=32000);
        $data=json_decode($raw,true,8);
        self::check(is_array($data));
        return $data;
    }

    private static function mm(mixed $value,int $min=0): int
    {
        self::check(is_int($value) && $value>=$min && $value<=1000000);
        return $value;
    }

    // O banheiro usa coordenadas locais da suíte antes do giro e integra sua área.
    public static function bath(array $room,mixed $data): array
    {
        self::check($room['type']==='Suíte' && is_array($data),'Banheiro interno disponível apenas na suíte.');
        $m=$room['measures'];
        $width=$m['width']['value'] ?? ($m['width']['min']===$m['width']['max']?$m['width']['min']:null);
        $depth=$m['depth']['value'] ?? ($m['depth']['min']===$m['depth']['max']?$m['depth']['min']:null);
        self::check($width && $depth,'Escolha largura e profundidade da suíte.');
        $w=self::mm($data['w']??null,1);
        $h=self::mm($data['h']??null,1);
        $x=self::mm($data['x']??null);
        $y=self::mm($data['y']??null);
        self::check($x+$w<=$width && $y+$h<=$depth && $w*$h<$width*$depth,
            'O banheiro precisa caber na suíte e deixar espaço para o quarto.');
        return compact('w','h','x','y');
    }

    public static function fromForm(array $room,array $input,array $existing): ?array
    {
        if (array_key_exists('bath',$input)) {
            if ($input['bath']==='') return null;
            return self::bath($room,self::decode($input['bath']));
        }
        return $room['type']==='Suíte' && isset($existing['bath']) ? self::bath($room,$existing['bath']) : null;
    }

    public static function moveBaths(array &$house,mixed $moves): void
    {
        self::check(is_array($moves) && array_is_list($moves) && count($moves)<=100);
        $ids=array_flip(array_column($house['rooms'],'id'));
        foreach ($moves as $move) {
            $id=$move['id']??null;
            self::check(is_string($id) && isset($ids[$id]),'Suíte indisponível ou repetida.');
            $i=$ids[$id];
            unset($ids[$id]);
            $bath=$house['rooms'][$i]['bath']??null;
            self::check(isset($bath),'Banheiro indisponível.');
            // Clientes 1.6.0–1.6.3 enviavam apenas a posição.
            if (array_key_exists('w',$move) || array_key_exists('h',$move)) {
                $bath['w']=$move['w']??null;
                $bath['h']=$move['h']??null;
            }
            $bath['x']=$move['x']??null;
            $bath['y']=$move['y']??null;
            $house['rooms'][$i]['bath']=self::bath($house['rooms'][$i],$bath);
        }
        foreach ($house['rooms'] as $room) {
            if (isset($room['bath'])) self::bath($room,$room['bath']);
        }
    }

    // A inclusão nunca substitui posições já gravadas. Para um esboço antigo,
    // o ponto de partida é a distribuição vista na prévia.
    public static function placeNew(array &$house,mixed $raw,int $count): void
    {
        $data=self::decode($raw);
        $new=$data['new']??null;
        self::check(is_array($new) && array_is_list($new) && count($new)===$count);
        $seed=$house['layout']['places']??($data['seed']??[]);
        self::check(is_array($seed) && array_is_list($seed) && count($seed)<=100-$count);
        $start=count($house['rooms'])-$count;
        foreach ($new as $i=>$p) {
            self::check(is_array($p));
            $seed[]=['id'=>$house['rooms'][$start+$i]['id'],'x'=>$p['x']??null,'y'=>$p['y']??null,'turn'=>$p['turn']??null];
        }
        $house['layout']=array_replace($house['layout']??[],['version'=>1,'wall'=>$house['layout']['wall']??0,'places'=>$seed]);
        FloorPlan::validate($house);
    }

    // Uma única operação no documento e uma única revisão, inclusive ao criar uma alternativa.
    public static function standard(array &$doc,int $index,array $input): void
    {
        $house=$doc['houses'][$index];
        $copy=($input['copy']??'0')==='1';
        self::check(!$house['rooms'] || $copy,'A construção já possui cômodos. Crie uma alternativa.');
        if ($copy) {
            self::check(count($doc['houses'])<20,'Limite de 20 construções atingido.');
            $house['id']=bin2hex(random_bytes(16));
            $house['name']='Planta padrão · '.(count($doc['houses'])+1);
            $house['rooms']=[];
            unset($house['note']);
        }
        self::check(FloorPlan::shape($house['measures'],true)!==null,'Defina as medidas da construção.');
        $list=self::decode($input['template']??null);
        $types=['Quarto','Quarto','Suíte','Corredor','Cozinha','Sala','Banheiro'];
        self::check(array_is_list($list) && count($list)===count($types));
        $places=[];
        foreach ($types as $i=>$type) {
            $data=$list[$i];
            self::check(($data['type']??null)===$type);
            $w=self::mm($data['w']??null,1);
            $h=self::mm($data['h']??null,1);
            $id=bin2hex(random_bytes(16));
            $name=$i<2?'Quarto '.($i+1):($i===6?'Banheiro comum':$type);
            $measures=Planning::measures(['basis'=>'sides','width'=>number_format($w/1000,3,'.',''),
                'depth'=>number_format($h/1000,3,'.','')]);
            $room=compact('id','name','type','measures');
            if ($type==='Suíte') $room['bath']=self::bath($room,$data['bath']??null);
            $house['rooms'][]=$room;
            $places[]=['id'=>$id,'x'=>$data['x']??null,'y'=>$data['y']??null,'turn'=>false];
        }
        $outer=array_values(array_filter($house['layout']['openings']??[],static fn($o)=>$o['id']==='frame'));
        $style=array_intersect_key($house['layout']??[],['canopy'=>true,'skins'=>true]);
        if(isset($style['skins'])) $style['skins']=array_values(array_filter($style['skins'],static fn($s)=>$s['id']==='frame'));
        $house['layout']=['version'=>1,'wall'=>$house['layout']['wall']??0,'places'=>$places]+$style;
        if ($outer) $house['layout']['openings']=$outer;
        FloorPlan::validate($house);
        if ($copy) $doc['houses'][]=$house;
        else $doc['houses'][$index]=$house;
    }
}
