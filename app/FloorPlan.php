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
        self::check(is_string($json) && strlen($json)<=48000);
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
        $house['layout']=['version'=>1,'wall'=>self::mm($data['wall'] ?? null,500),'places'=>$data['places']];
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
                $message='O cômodo ultrapassa o contorno da casa.';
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
    }
}
