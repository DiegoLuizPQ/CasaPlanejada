<?php
declare(strict_types=1);

require_once __DIR__.'/FloorPlan.php';
require_once __DIR__.'/SitePlan.php';
require_once __DIR__.'/RoomPlan.php';

// Medidas lineares em mm, áreas em mm². Não converter entradas decimais por ponto flutuante.
final class Planning
{
    public const TYPES = ['Quarto','Suíte','Sala','Cozinha','Banheiro','Lavabo','Escritório','Lavanderia',
        'Garagem','Varanda','Corredor','Circulação','Despensa','Closet','Outro'];

    private static function requireValid(bool $ok, string $message='Confira os dados informados.'): void
    {
        if (!$ok) throw new InvalidArgumentException($message);
    }

    private static function number(mixed $raw, bool $area=false, bool $zero=false): ?int
    {
        self::requireValid(is_string($raw));
        $raw = trim(str_replace(',','.',$raw));
        if ($raw === '') return null;
        $places = $area ? 6 : 3;
        self::requireValid(preg_match('/^[0-9]{1,7}(?:\.[0-9]{1,'.$places.'})?$/D',$raw) === 1,
            "Use um número com até $places casas decimais.");
        [$whole,$fraction] = array_pad(explode('.',$raw),2,'');
        $value = (int)($whole.str_pad($fraction,$places,'0'));
        self::requireValid(($zero || $value>0) && $value<=($area ? 1000000000000 : 1000000),
            'Confira as medidas. O limite por lado é de 1.000 m. Apenas recuos podem ser zero.');
        return $value;
    }

    private static function dimension(array $input, string $key): array
    {
        $range = ($input[$key.'Mode'] ?? 'fixed') === 'range';
        self::requireValid($range || ($input[$key.'Mode'] ?? 'fixed') === 'fixed');
        $area = $key === 'area';
        $value = self::number($input[$key] ?? '',$area);
        $min = $range ? self::number($input[$key.'Min'] ?? '',$area) : $value;
        $max = $range ? self::number($input[$key.'Max'] ?? '',$area) : $value;
        self::requireValid($min===null || $max===null || $min<=$max,'O mínimo não pode ultrapassar o máximo.');
        self::requireValid($value===null || (($min===null || $value>=$min) && ($max===null || $value<=$max)),
            'A medida escolhida está fora da faixa.');
        return ['mode'=>$range ? 'range' : 'fixed', 'min'=>$min, 'max'=>$max, 'value'=>$value];
    }

    private static function bounds(array $d, int $max): array
    {
        if ($d['value']!==null) return [$d['value'],$d['value']];
        return [$d['min'] ?? 1, $d['max'] ?? $max];
    }

    public static function measures(array $input, bool $land=false): array
    {
        // Formulários anteriores à 1.4.1 permitiam restrições simultâneas sem indicar o modo.
        $basis=$input['basis'] ?? null;
        self::requireValid(in_array($basis,[null,'sides','area','both'],true),'Escolha como informar as medidas.');
        $sides=$basis==='area' ? [] : $input;
        $width=self::dimension($sides,'width');
        $depth=self::dimension($sides,'depth');
        $area=self::dimension($basis==='sides' ? [] : $input,'area');
        [$w0,$w1]=self::bounds($width,1000000);
        [$d0,$d1]=self::bounds($depth,1000000);
        [$a0,$a1]=self::bounds($area,1000000000000);
        self::requireValid($w0*$d0<=$a1 && $w1*$d1>=$a0,
            'A largura e a profundidade não atendem à área informada.');
        if ($a0===$a1) {
            foreach ([[$w0,$w1],[$d0,$d1]] as [$lo,$hi]) {
                self::requireValid($lo!==$hi || $a0%$lo===0,'A área exige uma medida menor que a precisão de 1 mm.');
            }
        }
        $result=compact('width','depth','area');
        if ($basis!==null) $result['basis']=$basis;
        if ($land) {
            foreach (['front','back','left','right'] as $side) {
                $result['setbacks'][$side]=self::number($input[$side] ?? '',false,true);
            }
            $s=$result['setbacks'];
            self::requireValid($s['left']+$s['right']<$w1 && $s['front']+$s['back']<$d1,
                'Os recuos não deixam espaço disponível no terreno.');
        }
        return $result;
    }

    // A conta é feita em mm². Uma faixa ainda aberta reserva o mínimo do
    // ambiente e admite até o máximo da casa. Sem teto conhecido, não há bloqueio.
    private static function roomArea(array $m): int
    {
        $w=$m['width']['value'] ?? $m['width']['min'] ?? 0;
        $d=$m['depth']['value'] ?? $m['depth']['min'] ?? 0;
        return max($w*$d,$m['area']['value'] ?? $m['area']['min'] ?? 0);
    }

    private static function excess(array $house): int
    {
        $m=$house['measures'];
        $w=$m['width']['value'] ?? $m['width']['max'];
        $d=$m['depth']['value'] ?? $m['depth']['max'];
        $limit=$m['area']['value'] ?? $m['area']['max'] ?? PHP_INT_MAX;
        if ($w!==null && $d!==null) $limit=min($limit,$w*$d);
        $used=0;
        foreach ($house['rooms'] as $room) $used+=self::roomArea($room['measures']);
        return max(0,$used-$limit);
    }

    private static function checkCapacity(array $house,int $previous=0): void
    {
        $excess=self::excess($house);
        // Também permitir a correção gradual de projetos anteriores à 1.4.2.
        if (!$excess || $excess<$previous) return;
        $value=rtrim(rtrim(number_format($excess/1000000,6,',','.'),'0'),',');
        throw new InvalidArgumentException("Os cômodos excedem a área da construção em $value m².");
    }

    private static function index(array $items,mixed $id): int
    {
        $idx=array_search($id,array_column($items,'id'),true);
        if ($idx===false) throw new ProjectConflict();
        return $idx;
    }

    public static function change(array &$doc,array $input): void
    {
        $op=$input['op'] ?? '';
        if ($op==='implant') {
            $i=self::index($doc['lands'],$input['land']??null);
            SitePlan::implant($doc,$i,$input['implant']??null);
            return;
        }
        if ($op==='site') {
            $i=self::index($doc['lands'],$input['land']??null);
            SitePlan::save($doc,$i,$input['places']??null);
            return;
        }
        if ($op==='standard') {
            $i=self::index($doc['houses'],$input['house']??null);
            $candidate=$doc;
            RoomPlan::standard($candidate,$i,$input);
            self::checkCapacity($candidate['houses'][($input['copy']??'0')==='1'?count($candidate['houses'])-1:$i]);
            $doc=$candidate;
            return;
        }
        if ($op==='layout') {
            $i=self::index($doc['houses'],$input['house'] ?? null);
            $candidate=$doc['houses'][$i];
            FloorPlan::apply($candidate,$input['layout'] ?? null);
            self::checkCapacity($candidate);
            $doc['houses'][$i]=$candidate;
            return;
        }
        if ($op==='restore') {
            foreach ($doc['history'] ?? [] as $old) {
                if ((string)$old['revision']===($input['previous'] ?? null)) {
                    foreach ($old['document']['houses'] as $candidate) self::checkCapacity($candidate);
                    $doc=$old['document']+['history'=>$doc['history']];
                    return;
                }
            }
            throw new ProjectConflict();
        }
        self::requireValid(in_array($op,['create','edit','delete'],true));
        $kind=$input['kind'] ?? '';
        self::requireValid(in_array($kind,['house','room','land'],true));
        if ($kind==='room') {
            $house=self::index($doc['houses'],$input['house'] ?? null);
            $items=&$doc['houses'][$house]['rooms'];
        } elseif ($kind==='house') $items=&$doc['houses'];
        else $items=&$doc['lands'];
        $existing=[];
        if ($op!=='create') {
            $index=self::index($items,$input['item'] ?? null);
            $existing=$items[$index];
            if ($op==='delete') {
                self::requireValid(empty($doc['studies']),'Confira os estudos vinculados antes de excluir.');
                if ($kind==='house') SitePlan::remove($doc,$existing['id']);
                array_splice($items,$index,1);
                if ($kind==='room') FloorPlan::validate($doc['houses'][$house],true);
                return;
            }
        }
        $name=$input['label'] ?? null;
        self::requireValid(is_string($name) && preg_match('/^[^\x00-\x1f\x7f]{1,80}$/uD',$name)===1 &&
            preg_match('/\S/u',$name)===1,'Informe um nome de até 80 caracteres.');
        $name=trim($name);
        if ($kind==='land' && isset($existing['boundary'])) {
            // O contorno personalizado é editado no mapa. Conservar as medidas de origem.
            $items[$index]['name']=$name;
            return;
        }
        $entry=['name'=>$name,'measures'=>self::measures($input,$kind==='land')];
        if ($kind==='house') {
            $entry['rooms']=$existing['rooms'] ?? [];
            $type=$input['buildingType'] ?? $existing['buildingType'] ?? 'Construção';
            self::requireValid(is_string($type) && preg_match('/^[^\x00-\x1f\x7f]{1,48}$/uD',$type)===1
                && preg_match('/\S/u',$type)===1,'Informe um tipo de construção válido.');
            $entry['buildingType']=trim($type);
        }
        if ($kind==='room') {
            $entry['type']=$input['type'] ?? '';
            self::requireValid(in_array($entry['type'],self::TYPES,true),'Escolha o tipo do cômodo.');
            $entry['bath']=RoomPlan::fromForm($entry,$input,$existing);
        }
        if ($op==='edit') {
            if ($kind==='house') self::checkCapacity($entry,self::excess($existing));
            if ($kind==='room') {
                $candidate=$doc['houses'][$house];
                // Conferir a substituição sem somar o cômodo antigo duas vezes.
                $next=array_replace($items,[$index=>$entry]);
                self::checkCapacity(['measures'=>$candidate['measures'],'rooms'=>$next],self::excess($candidate));
            }
            $items[$index]=$entry+$existing;
            if ($kind!=='room') SitePlan::verify($doc);
            if ($kind==='house') FloorPlan::validate($items[$index],true);
            if ($kind==='room') FloorPlan::validate($doc['houses'][$house],true,$existing['id']);
            return;
        }
        $count=$kind==='room' ? ($input['quantity'] ?? '1') : '1';
        self::requireValid(is_string($count) && preg_match('/^(?:[1-9]|1[0-9]|20)$/D',$count)===1,
            'Adicione de 1 a 20 cômodos de cada vez.');
        $count=(int)$count;
        self::requireValid(count($items)+$count<=($kind==='room' ? 100 : 20),
            'Limite de 20 construções, 20 terrenos ou 100 cômodos por construção atingido.');
        if ($kind==='room') {
            self::checkCapacity(['measures'=>$doc['houses'][$house]['measures'],
                'rooms'=>array_merge($items,array_fill(0,$count,$entry))]);
        }
        for ($i=1;$i<=$count;++$i) {
            $entry['id']=bin2hex(random_bytes(16));
            $entry['name']=$count===1 ? $name : "$name $i";
            self::requireValid(preg_match('/^.{1,80}$/uD',$entry['name'])===1,'Encurte o nome para incluir a numeração.');
            $items[]=$entry;
        }
        if ($kind==='room' && isset($input['placement'])) {
            RoomPlan::placeNew($doc['houses'][$house],$input['placement'],$count);
        }
    }

    public static function snapshot(array &$doc,array $before,array $row): void
    {
        $history=$before['history'] ?? [];
        unset($before['history']);
        array_unshift($history,['revision'=>$row['revision'],'time'=>$row['updated_at'],'document'=>$before]);
        $doc['history']=array_slice($history,0,12);
        // Corte por tamanho além do limite de revisões. Nunca descartar o estado corrente.
        while (count($doc['history'])>1 && strlen(json_encode($doc,JSON_THROW_ON_ERROR))>3000000) array_pop($doc['history']);
        self::requireValid(strlen(json_encode($doc,JSON_THROW_ON_ERROR))<=3500000,'O projeto atingiu o limite de tamanho.');
    }

    // Projeção efêmera da planta. O terreno persiste apenas a referência à construção.
    private static function siteBuilding(array $house): array
    {
        $item=array_intersect_key($house,array_flip(['id','name','measures','buildingType']));
        $layout=$house['layout']??null;
        $positions=array_column($layout['places']??[],null,'id');
        $parts=[];
        $exact=static fn(array $d)=>$d['value']??($d['min']===$d['max']?$d['min']:null);
        foreach ($house['rooms'] as $index=>$room) {
            $id=$room['id'];
            $place=$positions[$id]??null;
            if ($layout!==null && !$place) continue;
            $m=$room['measures'];
            $size=FloorPlan::shape($m,false);
            if (!$size) continue;
            $part=['id'=>$id,'index'=>$index,'name'=>$room['name'],'w'=>$size[0],'h'=>$size[1],
                'free'=>!$exact($m['width']) || !$exact($m['depth']),'area'=>self::roomArea($m)];
            if (isset($room['bath'])) $part['bath']=$room['bath'];
            if ($place) $part+=['x'=>$place['x'],'y'=>$place['y'],'turn'=>$place['turn']];
            $parts[]=$part;
        }
        if ($parts || !empty($layout['openings']) || !empty($layout['skins']) || !empty($layout['canopy'])) $item['floor']=['parts'=>$parts,'saved'=>$layout!==null,'wall'=>$layout['wall']??0,
            'openings'=>$layout['openings']??[]]+array_intersect_key($layout??[],['canopy'=>true,'skins'=>true,'fixtures'=>true]);
        return $item;
    }

    public static function client(array $doc, string $section): array
    {
        $history=[];
        foreach ($doc['history'] ?? [] as $version) {
            $history[]=['revision'=>$version['revision'],'time'=>$version['time']];
        }
        $houses=$doc['houses'];
        if ($section!=='house') {
            foreach (array_keys($houses) as $i) {
                unset($houses[$i]['note']);
                if ($section==='land') $houses[$i]=self::siteBuilding($houses[$i]);
            }
        }
        return ($section==='land'?['studyNote'=>$doc['notes']['study']]:[])+['houses'=>$houses,
            'lands'=>$section==='house' ? [] : $doc['lands'],'history'=>$history];
    }
}
