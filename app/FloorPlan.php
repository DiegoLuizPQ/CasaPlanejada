<?php
declare(strict_types=1);

// O cliente envia apenas coordenadas locais em mm e as medidas que decidiu alterar.
// A geometria e a propriedade de cada bloco são conferidas novamente em PHP.
final class FloorPlan
{
    private static function check(bool $ok,string $message='Planta inválida.'): void
    {
        if (!$ok) throw new InvalidArgumentException($message);
    }

    private static function mm(mixed $n,int $max=1000000): int
    {
        self::check(is_int($n) && $n>=0 && $n<=$max,'Medida fora dos limites.');
        return $n;
    }

    public static function shape(array $m,bool $outer): ?array
    {
        $dims=[];
        foreach (['width','depth','area'] as $key) {
            $d=$m[$key];
            $dims[]=$d['value'] ?? ($d['min']===$d['max'] ? $d['min'] : null);
        }
        [$w,$h,$a]=$dims;
        if ($w && $h) return [$w,$h];
        $bound=$outer?'max':'min';
        $bw=$w ?? $m['width'][$bound];
        $bh=$h ?? $m['depth'][$bound];
        $product=$bw && $bh ? $bw*$bh : null;
        $area=$a ?? $m['area'][$bound];
        if ($product) $area=$area ? ($outer?min($product,$area):max($product,$area)) : $product;
        if (!$area) return null;
        if ($product===$area) return [$bw,$bh];
        $w=$w ?? ($h ? (int)ceil($area/$h) : max(1,(int)round(sqrt($area))));
        $h=$h ?? (int)ceil($area/$w);
        if ($w>1000000 || $h>1000000) return null;
        return [$w,$h];
    }

    private static function size(array &$m,array $change): void
    {
        foreach (['width','depth'] as $key) {
            $n=self::mm($change[$key] ?? null);
            self::check($n>0);
            $d=$m[$key];
            if ($d['mode']==='fixed') {
                self::check($d['value']===null || $d['value']===$n || ($change['unlock'] ?? false)===true,
                    'Destrave as medidas fixas antes de redimensionar.');
                $d['min']=$d['max']=$n;
            } else {
                self::check($n>=($d['min'] ?? 1) && $n<=($d['max'] ?? 1000000),'Medida fora da faixa.');
            }
            $d['value']=$n;
            $m[$key]=$d;
        }
        $area=$m['width']['value']*$m['depth']['value'];
        $a=$m['area'];
        self::check($area>=($a['value'] ?? $a['min'] ?? 1) && $area<=($a['value'] ?? $a['max'] ?? 1000000000000),
            'As medidas não atendem à área do cômodo.');
        $m['basis']=$a['min']!==null || $a['max']!==null || $a['value']!==null ? 'both' : 'sides';
    }

    public static function apply(array &$house,mixed $json): void
    {
        self::check(is_string($json) && strlen($json)<=140000);
        $data=json_decode($json,true,8);
        self::check(is_array($data) && is_array($data['places'] ?? null) && array_is_list($data['places'])
            && count($data['places'])<=100);
        $changes=$data['sizes'] ?? [];
        self::check(is_array($changes) && array_is_list($changes) && count($changes)<=100);
        $index=array_flip(array_column($house['rooms'],'id'));
        foreach ($changes as $change) {
            $id=$change['id'] ?? null;
            self::check(is_string($id) && isset($index[$id]),'Cômodo indisponível ou repetido.');
            self::size($house['rooms'][$index[$id]]['measures'],$change);
            unset($index[$id]);
        }
        RoomPlan::moveBaths($house,$data['bathMoves']??[]);
        $openings=array_key_exists('openings',$data)?$data['openings']:($house['layout']['openings']??[]);
        self::check(is_array($openings) && array_is_list($openings) && count($openings)<=600);
        // Clientes anteriores podem salvar outra medida sem enviar os acabamentos.
        $skins=$data['skins']??($house['layout']['skins']??[]);
        $fixtures=array_key_exists('fixtures',$data)?$data['fixtures']:($house['layout']['fixtures']??[]);
        self::check(is_array($fixtures) && array_is_list($fixtures) && count($fixtures)<=100,'Limite de 100 itens por construção.');
        $canopy=$data['canopy']??($house['layout']['canopy']??false);
        self::check(is_bool($canopy) && is_array($skins) && array_is_list($skins) && count($skins)<=404);
        $house['layout']=['version'=>1,'wall'=>self::mm($data['wall'] ?? null,500),'places'=>$data['places']];
        if ($fixtures) $house['layout']['fixtures']=$fixtures;
        if ($canopy) $house['layout']['canopy']=true;
        if ($skins) $house['layout']['skins']=$skins;
        if ($openings) $house['layout']['openings']=$openings;
        self::validate($house);
    }

    // Edições pelo cadastro podem deixar um bloco sem espaço. Manter as outras posições.
    public static function validate(array &$house,bool $reconcile=false,?string $last=null): void
    {
        if (!isset($house['layout'])) return;
        $plan=$house['layout'];
        $gap=$plan['wall'];
        $frame=self::shape($house['measures'],true);
        self::check(!$frame || min($frame)>2*$gap || $reconcile,'As paredes ocupam todo o contorno.');
        if($reconcile && $frame && min($frame)<=2*$gap) $gap=$house['layout']['wall']=0;
        $rooms=array_column($house['rooms'],'measures','id');
        if (isset($plan['skins'])) {
            $sides=[];
            foreach ($plan['skins'] as $skin) {
                $id=$skin['id']??null;
                $side=$skin['side']??null;
                $mode=$skin['mode']??null;
                if ($reconcile && $id!=='frame' && is_string($id) && !isset($rooms[$id])) continue;
                self::check(is_string($id) && ($id==='frame'||isset($rooms[$id]))
                    && in_array($side,['n','e','s','w'],true) && in_array($mode,['half','glass'],true)
                    && !isset($sides[$id.':'.$side]),'Confira o acabamento da parede.');
                self::check($mode==='half' || !array_key_exists('counter',$skin),'O balcão requer uma meia parede.');
                $spec=compact('id','side','mode');
                if ($mode==='half') {
                    $height=self::mm($skin['height']??null,2000);
                    self::check($height>=400,'Use uma altura de 0,40 a 2 m.');
                    $spec['height']=$height;
                    if (array_key_exists('counter',$skin)) {
                        $depth=self::mm($skin['counter'],1000);
                        self::check($depth>=200,'Use um tampo de 20 a 100 cm de profundidade.');
                        $spec['counter']=$depth;
                    }
                }
                $sides[$id.':'.$side]=$spec;
            }
            $house['layout']['skins']=array_values($sides);
        }
        $rects=$places=[];
        if ($last!==null) {
            usort($plan['places'],static fn($a,$b)=>($a['id']===$last)<=>($b['id']===$last));
        }
        foreach ($plan['places'] as $p) {
            $id=$p['id'] ?? null;
            if ($reconcile && !isset($rooms[$id])) continue;
            self::check(is_string($id) && isset($rooms[$id]) && is_bool($p['turn'] ?? null),
                'Cômodo indisponível ou repetido.');
            $size=self::shape($rooms[$id],false);
            unset($rooms[$id]);
            if ($reconcile && !$size) continue;
            self::check($size!==null,'Defina as medidas do cômodo.');
            [$w,$h]=$p['turn'] ? array_reverse($size) : $size;
            $x=self::mm($p['x'] ?? null);
            $y=self::mm($p['y'] ?? null);
            $message=null;
            if ($x<$gap || $y<$gap || $x+$w+$gap>($frame[0] ?? 1000000) || $y+$h+$gap>($frame[1] ?? 1000000)) {
                $message='O cômodo ultrapassa o contorno da construção.';
            }
            foreach ($rects as [$a,$b,$right,$bottom]) {
                if ($x<$right+$gap && $x+$w+$gap>$a && $y<$bottom+$gap && $y+$h+$gap>$b) {
                    $message='Há sobreposição de cômodos ou falta espaço para a parede.';
                    break;
                }
            }
            if ($message && $reconcile) continue;
            if ($message) throw new InvalidArgumentException($message);
            $rects[]=[$x,$y,$x+$w,$y+$h];
            $places[]=['id'=>$id,'x'=>$x,'y'=>$y,'turn'=>$p['turn']];
        }
        $house['layout']['places']=$places;
        if (isset($plan['openings'])) {
            $house['layout']['openings']=self::openings($house,$plan['openings'],$reconcile);
        }
        if (isset($plan['fixtures'])) {
            $fixed=self::fixtures($house,$plan['fixtures'],$reconcile);
            if ($fixed) $house['layout']['fixtures']=$fixed;
            else unset($house['layout']['fixtures']);
        }
    }

    // Medidas locais antes do giro, sem duplicar o item no terreno.
    private static function fixtures(array $house,array $items,bool $reconcile): array
    {
        $models=json_decode(file_get_contents(__DIR__.'/fixtures.json'),true,4,JSON_THROW_ON_ERROR);
        $rooms=array_column($house['rooms'],null,'id');
        $result=[];
        foreach ($items as $entry) {
            self::check(is_array($entry));
            $id=$entry['id']??null;
            $bath=$entry['bath']??null;
            $kind=$entry['kind']??null;
            self::check(is_string($id) && is_bool($bath) && is_string($kind) && isset($models[$kind]),'Item fixo inválido.');
            $room=$rooms[$id]??null;
            if (!$room || ($bath && !isset($room['bath']))) {
                if ($reconcile) continue;
                self::check(false,'Confira o cômodo do item fixo.');
            }
            $size=$bath?[$room['bath']['w'],$room['bath']['h']]:self::shape($room['measures'],false);
            $x=self::mm($entry['x']??null);
            $y=self::mm($entry['y']??null);
            $w=self::mm($entry['w']??null,10000);
            $d=self::mm($entry['d']??null,10000);
            $z=self::mm($entry['z']??null,2600);
            $q=self::mm($entry['q']??null,3);
            self::check(min($w,$d)>=40 && ($models[$kind][4]===0?$z===0:$z>=100),'Confira as medidas do item.');
            if ($kind==='granite') {
                self::check($w>=600 && $d>=400 && $z>=500 && $z<=2200,'Confira o tamanho da bancada com cuba e torneira.');
            }
            [$width,$depth]=$q%2?[$d,$w]:[$w,$d];
            self::check($size && $x+$width<=$size[0] && $y+$depth<=$size[1],
                'Um item fixo não cabe mais. Mova ou ajuste a peça antes de reduzir o cômodo.');
            $b=$room['bath']??null;
            self::check($bath || !$b || $x+$width<=$b['x'] || $x>=$b['x']+$b['w']
                || $y+$depth<=$b['y'] || $y>=$b['y']+$b['h'],'Um item do quarto ocupa o banho da suíte.');
            $fixture=compact('id','bath','kind','x','y','w','d','z','q');
            // Sem a chave, preserva a passagem livre dos boxes da 1.14.
            if (in_array($kind,['cabin','cabinLeft'],true)) {
                self::check($w>=700 && $d>=500 && $z>=1000 && !array_key_exists('slider',$entry),
                    'A cabine inclui a porta e precisa de pelo menos 70 × 50 cm e 100 cm de altura.');
            } elseif (array_key_exists('slider',$entry)) {
                self::check($entry['slider']===true && $models[$kind][0]==='Box'
                    && $w>=700 && $d>=450 && $z>=1000,'Confira as medidas e a porta do box.');
                $fixture['slider']=true;
            }
            $result[]=$fixture;
        }
        return $result;
    }

    // Coordenadas da parede antes do giro. Aberturas acompanham o cômodo.
    private static function openings(array $house,array $items,bool $reconcile): array
    {
        $rooms=array_column($house['rooms'],null,'id');
        $catalog=json_decode(file_get_contents(__DIR__.'/openings.json'),true,4,JSON_THROW_ON_ERROR);
        $out=$intervals=[];
        foreach ($items as $item) {
            $id=$item['id']??null;
            $bath=$item['bath']??null;
            $kind=$item['kind']??null;
            $side=$item['side']??null;
            self::check(is_string($id) && is_bool($bath) && is_string($kind) && isset($catalog[$kind])
                && in_array($side,['n','e','s','w'],true),'Abertura inválida.');
            if ($id==='frame') {
                self::check(!$bath,'Abertura inválida.');
                $size=self::shape($house['measures'],true);
            } else {
                if ($reconcile && (!isset($rooms[$id]) || ($bath && !isset($rooms[$id]['bath'])))) continue;
                self::check(isset($rooms[$id]),'Cômodo indisponível.');
                $room=$rooms[$id];
                $size=self::shape($room['measures'],false);
                if ($bath) {
                    self::check(isset($room['bath']),'Banheiro indisponível.');
                    $size=[$room['bath']['w'],$room['bath']['h']];
                }
            }
            $offset=self::mm($item['offset']??null);
            $width=self::mm($item['width']??null);
            self::check($size && $width>0 && $offset+$width<=$size[in_array($side,['n','s'],true)?0:1],
                'Ajuste as aberturas na planta antes de reduzir a parede.');
            $key=$id.':'.(int)$bath.':'.$side;
            foreach ($intervals[$key]??[] as [$start,$end]) {
                self::check($offset>=$end || $offset+$width<=$start,'Há aberturas sobrepostas.');
            }
            $intervals[$key][]=[$offset,$offset+$width];
            $out[]=compact('id','bath','kind','side','offset','width');
        }
        return $out;
    }
}
