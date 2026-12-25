<?php
declare(strict_types=1);

// Coordenadas relativas ao canto superior esquerdo da área útil do terreno.
final class SitePlan
{
    private static function sides(array $measures): array
    {
        $result=[];
        foreach (['width','depth'] as $key) {
            $d=$measures[$key];
            $value=$d['value'] ?? ($d['min']===$d['max'] ? $d['min'] : null);
            if (!$value) throw new InvalidArgumentException('Defina os dois lados antes de posicionar no terreno.');
            $result[]=$value;
        }
        return $result;
    }

    private static function validate(array $doc,array $land,array $places): array
    {
        if (!array_is_list($places) || count($places)>20) throw new InvalidArgumentException('Encaixe inválido.');
        if (!$places) return [];
        [$width,$height]=self::sides($land['measures']);
        $s=$land['measures']['setbacks'];
        if (in_array(null,$s,true)) throw new InvalidArgumentException('Preencha os recuos do terreno, inclusive os de 0 m.');
        $width-=$s['left']+$s['right'];
        $height-=$s['front']+$s['back'];
        $available=array_column($doc['houses'],null,'id');
        $result=[];
        $bounds=[];
        foreach ($places as $p) {
            $id=$p['id']??null;
            $x=$p['x']??null;
            $y=$p['y']??null;
            $turn=$p['turn']??null;
            if (!is_string($id) || !isset($available[$id]) || !is_int($x) || !is_int($y) || !is_bool($turn))
                throw new InvalidArgumentException('Construção repetida ou posição inválida.');
            [$w,$h]=self::sides($available[$id]['measures']);
            unset($available[$id]);
            if ($turn) [$w,$h]=[$h,$w];
            if ($x<0 || $y<0 || $x+$w>$width || $y+$h>$height)
                throw new InvalidArgumentException('Ajuste o encaixe no terreno. A construção ultrapassa a área útil.');
            foreach ($bounds as [$a,$b,$right,$bottom]) {
                if ($x<$right && $x+$w>$a && $y<$bottom && $y+$h>$b)
                    throw new InvalidArgumentException('Ajuste o encaixe no terreno. Há construções sobrepostas.');
            }
            $bounds[]=[$x,$y,$x+$w,$y+$h];
            $result[]=compact('id','x','y','turn');
        }
        return $result;
    }

    public static function save(array &$doc,int $index,mixed $raw): void
    {
        if (!is_string($raw) || strlen($raw)>8000 || !is_array($places=json_decode($raw,true,5)) || !str_starts_with(ltrim($raw),'['))
            throw new InvalidArgumentException('Encaixe inválido.');
        $doc['lands'][$index]['buildings']=self::validate($doc,$doc['lands'][$index],$places);
    }

    public static function verify(array $doc): void
    {
        foreach ($doc['lands'] as $land) self::validate($doc,$land,$land['buildings']??[]);
    }

    public static function remove(array &$doc,string $id): void
    {
        foreach ($doc['lands'] as &$land) {
            if (isset($land['buildings'])) $land['buildings']=array_values(array_filter(
                $land['buildings'],static fn($p)=>$p['id']!==$id));
        }
    }
}
