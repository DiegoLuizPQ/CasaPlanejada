<?php
declare(strict_types=1);

// Coordenadas em mm. Cada vértice leva o recuo da aresta até o vértice seguinte.
final class Parcel
{
    private const EPS=0.000001;
    private static function check(bool $ok,string $message='Contorno inválido.'): void
    {
        if (!$ok) throw new InvalidArgumentException($message);
    }
    private static function cross(array $a,array $b,array $p): int|float
    {
        return ($b[0]-$a[0])*($p[1]-$a[1])-($b[1]-$a[1])*($p[0]-$a[0]);
    }
    private static function intersects(array $a,array $b,array $c,array $d): bool
    {
        foreach ([0,1] as $k) {
            if (max($a[$k],$b[$k])<min($c[$k],$d[$k]) || max($c[$k],$d[$k])<min($a[$k],$b[$k])) return false;
        }
        return self::cross($a,$b,$c)*self::cross($a,$b,$d)<=0 && self::cross($c,$d,$a)*self::cross($c,$d,$b)<=0;
    }
    public static function polygon(mixed $points): array
    {
        self::check(is_array($points) && array_is_list($points) && count($points)>=3 && count($points)<=64,
            'Use de 3 a 64 vértices.');
        $n=count($points);
        foreach ($points as $p) {
            self::check(is_array($p) && array_is_list($p) && count($p)===3);
            foreach ($p as $k=>$v) {
                if ($k===2 && $v===null) continue;
                self::check(is_int($v) && $v>=0 && $v<=1000000,'Confira as coordenadas e os recuos.');
            }
        }
        $area=0;
        foreach ($points as $i=>$a) {
            $b=$points[($i+1)%$n]; $c=$points[($i+2)%$n];
            self::check($a[0]!==$b[0] || $a[1]!==$b[1],'Vértices repetidos.');
            if (self::cross($a,$b,$c)===0) {
                self::check(($b[0]-$a[0])*($c[0]-$b[0])+($b[1]-$a[1])*($c[1]-$b[1])>0,'Divisas sobrepostas.');
            }
            $area+=$a[0]*$b[1]-$a[1]*$b[0];
            for ($j=$i+2;$j<$n;$j++) {
                if (!$i && $j===$n-1) continue;
                self::check(!self::intersects($a,$b,$points[$j],$points[($j+1)%$n]),'As divisas se cruzam.');
            }
        }
        self::check($area!==0,'Contorno sem área.');
        return $points;
    }
    // x e y são o canto superior esquerdo da caixa envolvente, inclusive após um giro.
    public static function box(int $x,int $y,int $w,int $h,int $angle): array
    {
        $s=sin(deg2rad($angle)); $c=cos(deg2rad($angle));
        $u=$w/2; $v=$h/2;
        return [$x+abs($c)*$u+abs($s)*$v,$y+abs($s)*$u+abs($c)*$v,$u,$v,$c,$s];
    }
    private static function local(array $r,array $p): array
    {
        [$x,$y,$u,$v,$c,$s]=$r;
        return [($p[0]-$x)*$c+($p[1]-$y)*$s,($p[1]-$y)*$c-($p[0]-$x)*$s];
    }
    // Testar os dois eixos de cada caixa. Encostar é permitido.
    public static function overlap(array $a,array $b): bool
    {
        $c=abs($a[4]*$b[4]+$a[5]*$b[5]); $s=abs($a[4]*$b[5]-$a[5]*$b[4]);
        foreach ([[$a,$b],[$b,$a]] as [$r,$q]) {
            [$x,$y]=self::local($r,$q);
            if (abs($x)+self::EPS >= $r[2]+$c*$q[2]+$s*$q[3] ||
                abs($y)+self::EPS >= $r[3]+$s*$q[2]+$c*$q[3]) return false;
        }
        return true;
    }
    public static function fits(array $r,array $points): bool
    {
        // Centro interno + nenhuma divisa atravessando o interior. Testar apenas
        // os cantos deixaria passar reentrâncias de terrenos em L ou U.
        [$cx,$cy,$u,$v]=$r;
        $inside=false; $n=count($points);
        foreach ($points as $i=>$a) {
            $b=$points[($i+1)%$n];
            if (($a[1]>$cy)!==($b[1]>$cy) && $cx<$a[0]+($cy-$a[1])*($b[0]-$a[0])/($b[1]-$a[1])) $inside=!$inside;
            [$x,$y]=self::local($r,$a); [$xx,$yy]=self::local($r,$b);
            $dx=$xx-$x; $dy=$yy-$y; $len=hypot($dx,$dy);
            $gap=$a[2]-self::EPS;
            if (min($x,$xx)>=$u+$gap || max($x,$xx)<=-$u-$gap ||
                min($y,$yy)>=$v+$gap || max($y,$yy)<=-$v-$gap) continue;
            if (min($x,$xx)<$u-self::EPS && max($x,$xx)>-$u+self::EPS &&
                min($y,$yy)<$v-self::EPS && max($y,$yy)>-$v+self::EPS &&
                abs($x*$dy-$y*$dx)<$u*abs($dy)+$v*abs($dx)-self::EPS*$len) return false;
            if ($gap<=0) continue;
            // A menor distância entre segmentos disjuntos ocorre numa extremidade.
            foreach ([[$x,$y],[$xx,$yy]] as [$px,$py]) {
                if (hypot(max(0,abs($px)-$u),max(0,abs($py)-$v))<$gap) return false;
            }
            foreach ([-$u,$u] as $px) foreach ([-$v,$v] as $py) {
                $t=max(0,min(1,(($px-$x)*$dx+($py-$y)*$dy)/($len*$len)));
                if (hypot($px-$x-$t*$dx,$py-$y-$t*$dy)<$gap) return false;
            }
        }
        return $inside;
    }
}
