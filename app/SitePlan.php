<?php
declare(strict_types=1);

require_once __DIR__.'/Parcel.php';

// Retângulos mantêm a origem histórica da área útil. Polígonos usam coordenadas do desenho.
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
        $points=$land['boundary']??null;
        if ($points===null) {
            [$w,$h]=self::sides($land['measures']);
            $s=$land['measures']['setbacks'];
            if (in_array(null,$s,true)) throw new InvalidArgumentException('Informe os recuos, inclusive os de 0 m.');
            $w-=$s['left']+$s['right'];
            $h-=$s['front']+$s['back'];
            $points=[[0,0,0],[$w,0,0],[$w,$h,0],[0,$h,0]];
        }
        if (in_array(null,array_column($points,2),true)) throw new InvalidArgumentException('Informe o recuo de cada divisa.');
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
            $angle=array_key_exists('angle',$p)?$p['angle']:($turn?90:0);
            if (!is_int($angle) || $angle<0 || $angle>=360 || $turn!==($angle===90)
                || $x<0 || $y<0 || $x>1000000 || $y>1000000) throw new InvalidArgumentException('Posição ou giro inválido.');
            $r=Parcel::box($x,$y,$w,$h,$angle);
            if (!Parcel::fits($r,$points)) throw new InvalidArgumentException('A construção ultrapassa o terreno ou um recuo.');
            foreach ($bounds as $other) {
                if (Parcel::overlap($r,$other)) throw new InvalidArgumentException('Há construções sobrepostas.');
            }
            $bounds[]=$r;
            $entry=compact('id','x','y','turn');
            if ($angle!==0 && $angle!==90) $entry['angle']=$angle;
            $result[]=$entry;
        }
        return $result;
    }

    public static function implant(array &$doc,int $index,mixed $raw): void
    {
        if (!is_string($raw) || strlen($raw)>16000) throw new InvalidArgumentException('Implantação inválida.');
        $data=json_decode($raw,true,6);
        if (!is_array($data) || !array_key_exists('boundary',$data) || !is_array($data['places']??null))
            throw new InvalidArgumentException('Implantação inválida.');
        $land=$doc['lands'][$index];
        if ($data['boundary']===null) unset($land['boundary']);
        else $land['boundary']=Parcel::polygon($data['boundary']);
        $land['buildings']=self::validate($doc,$land,$data['places']);
        // Ao preencher apenas as distâncias em branco, manter a edição por
        // largura e profundidade do retângulo e a origem histórica da área útil.
        $original=$doc['lands'][$index];
        $s=$original['measures']['setbacks'];
        if (!isset($original['boundary']) && isset($land['boundary']) && $land['buildings']
            && in_array(null,$s,true)) {
            $m=$original['measures'];
            $w=$m['width']['value']??($m['width']['min']===$m['width']['max']?$m['width']['min']:null);
            $h=$m['depth']['value']??($m['depth']['min']===$m['depth']['max']?$m['depth']['min']:null);
            $p=$land['boundary'];
            if ($w && $h && array_column($p,0)===[0,$w,$w,0] && array_column($p,1)===[0,0,$h,$h]) {
                $gaps=array_combine(['back','right','front','left'],array_column($p,2));
                $unchanged=true;
                foreach ($s as $key=>$old) {
                    if ($old!==null && $old!==$gaps[$key]) $unchanged=false;
                }
                if ($unchanged) {
                    unset($land['boundary']);
                    $land['measures']['setbacks']=$gaps;
                    $relative=$land['buildings'];
                    foreach ($relative as $i=>$entry) {
                        $relative[$i]['x']-=$gaps['left'];
                        $relative[$i]['y']-=$gaps['back'];
                    }
                    $land['buildings']=self::validate($doc,$land,$relative);
                }
            }
        }
        $doc['lands'][$index]=$land;
    }

    public static function save(array &$doc,int $index,mixed $raw): void
    {
        if (isset($doc['lands'][$index]['boundary']) || array_column($doc['lands'][$index]['buildings']??[],'angle'))
            throw new InvalidArgumentException('Reabra o terreno no novo editor.');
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
