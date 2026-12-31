import {at,boxFront,category,inset,glass,hasDoor,isBox,isCabin,isHeavy,type Fixture} from './itens';
import {solid,type Portal,type World} from './volumes';

type V=[number,number,number];
type Face=(a:V,b:V,c:V,d:V,color:number,light?:number,shade?:number)=>void;
type Block=(x:number,y:number,w:number,d:number,low:number,high:number,color:number,cap?:number)=>void;
const ice=0xf5f6ef,water=0xa2cbd1,metal=0xa8b7bc,dark=0x415d63,oak=0xaf835d;

// Geometria paramétrica de baixo custo. Primeiro o giro do item e do cômodo,
// depois a transformação da construção (inclusive ângulos livres no terreno).
export function drawItem(f:Fixture,point:(x:number,h:number,z:number)=>V,block:Block,
    face:Face,glassFace:Face,world?:World,display?:Portal[]){
    const {w,d,z,kind:k}=f,base=f.bath?91:88;
    const p=(u:number,v:number,h:number)=>{
        const {x,y}=at(f,u,v);
        return point(x,base+h,y);
    };
    function part(x:number,y:number,a:number,b:number,h:number,H:number,color:number,cap=color){
        const A=at(f,x,y),B=at(f,x+a,y+b);
        block(Math.min(A.x,B.x),Math.min(A.y,B.y),Math.abs(A.x-B.x),Math.abs(A.y-B.y),base+h,base+H,color,cap);
    }
    function obstacle(x:number,y:number,a:number,b:number,h:number){
        world?.walls.push(solid(p(x,y+b/2,0),p(x+a,y+b/2,0),h/1000,b/1000));
    }
    // Anéis elípticos para louças, assentos, duchas e cubas.
    function ring(cx:number,cy:number,a:number,b:number,h:number,H:number,color:number,scale=1,inner=0){
        const n=16;
        const pt=(i:number,r:number,height:number)=>p(cx+a*r*Math.cos(i*2*Math.PI/n),cy+b*r*Math.sin(i*2*Math.PI/n),height);
        for(let i=0;i<n;i++){
            const j=i+1;
            if(H>h) face(pt(i,scale,h),pt(j,scale,h),pt(j,1,H),pt(i,1,H),color,.85+.12*Math.sin(i*2*Math.PI/n),.84);
            face(pt(i,1,H),pt(j,1,H),pt(j,inner,H),pt(i,inner,H),color);
        }
    }
    if(isBox(k)){
        for(const g of glass(f)){
            const {x,y,w:a,h:b}=g,side=b>a;
            const u=x+(side?a/2:0),v=y+(side?0:b/2),U=x+a-(side?a/2:0),V=y+b-(side?0:b/2);
            glassFace(p(u,v,0),p(U,V,0),p(U,V,z),p(u,v,z),0x81c6d6);
            part(x,y,a,b,0,18,dark);part(x,y,a,b,z-22,z,metal);
            part(x,y,15,15,0,z,dark);part(x+a-15,y+b-15,15,15,0,z,dark);
            obstacle(x,y,a,b,z);
        }
        if(isCabin(k)){
            // Perfis largos no alto ajudam a distinguir a cabine na vista de cima.
            const rail=0x28585c;
            for(const y of [0,d-32]) part(0,y,w,32,z-25,z+2,rail);
            for(const x of [0,w-32]){
                part(x,32,32,d-64,z-25,z+2,rail);
                part(x,d-32,32,32,0,z-25,rail);
            }
        }
        if(hasDoor(f)){
            const {x,gap,left}=boxFront(f);
            const a=p(left?x+gap:x,d-30,0),b=p(left?x:x+gap,d-30,0);
            const door:Portal={...solid(a,b,z/1000,.018),box:true,kind:'glassSlide'};
            world?.portals.push(door);
            display?.push(door);
            part(x,d-45,gap,42,z-18,z,metal);
            part(x,d-45,gap,42,0,8,dark);
        }
        return;
    }
    if(isHeavy(k)) obstacle(0,0,w,d,z);
    switch(category(k)){
        case 'Ralo':
            if(k==='round') ring(w/2,d/2,w/2,d/2,0,5,metal);
            else part(0,0,w,d,0,5,metal);
            for(let i=1;i<=(k==='linear'?12:4);i++)
                part(w*i/(k==='linear'?13:5)-4,d*.23,8,d*.54,5,7,dark);
            return;
        case 'Chuveiro':
            if(k==='rain'){
                part(w*.45,d*.45,w*.1,d*.1,z,2780-base,metal);
                ring(w/2,d/2,w/2,d/2,z-25,z,metal);
                face(p(.17*w,.17*d,z-25),p(.83*w,.17*d,z-25),p(.83*w,.83*d,z-25),p(.17*w,.83*d,z-25),dark);
            }else{
                part(.38*w,0,.24*w,.65*d,z-30,z+10,ice);
                ring(.5*w,.65*d,.5*w,.35*d,z-85,z+20,ice,.88);
                part(.32*w,.50*d,.36*w,.33*d,z-88,z-84,dark);
                part(.42*w,0,.16*w,25,z*.5,z*.5+50,metal);
            }
            return;
        case 'Torneira':{
            const H=k==='wallTap'?z:Math.min(2670,z+(k==='tallTap'?300:125));
            if(k!=='wallTap') part(.18*w,0,.64*w,.25*d,z,H,metal);
            part(0,0,w,d,H-24,H,metal,0xd2e1e1);
            part(.2*w,.83*d,.6*w,.17*d,H-52,H-24,dark);
            return;
        }
        case 'Vaso sanitário':{
            const h=k==='tank'?z*.53:z;
            part(.1*w,0,.8*w,.44*d,k==='hung'?h*.48:0,h*.91,ice);
            if(k==='tank'){
                part(0,0,w,d*.24,h*.80,z,ice);
                part(w*.44,d*.09,w*.12,d*.06,z,z+3,metal);
            }
            ring(w*.5,d*.6,w*.5,d*.4,k==='hung'?h*.46:0,h*.91,ice,.61);
            ring(w*.5,d*.6,w*.49,d*.39,h*.92,h*.93,water);
            ring(w*.5,d*.6,w*.5,d*.4,h*.94,h,ice,1,.68);
            return;
        }
        case 'Pia de banheiro':{
            const bowl=k==='vanity'?Math.min(135,z*.55):Math.min(155,z*.5);
            if(k==='pedestal') part(.33*w,0,w*.34,d*.68,0,z-bowl,ice);
            if(k==='vanity') part(0,0,w,d,z-bowl-40,z-bowl,oak,0xe8d4b9);
            else part(0,0,w,d*.48,z-bowl,z-8,ice);
            const a=Math.min(w*.48,200),b=Math.min(d*.44,200);
            ring(w*.5,d*.55,a,b,z-bowl,z,ice,.74,.88);
            ring(w*.5,d*.55,a*.88,b*.88,z-bowl*.78,z-2,0xc4dcdd,.68);
            part(.48*w,d*.52,.04*w,d*.06,z-2,z+1,metal);
            return;
        }
        case 'Pia de cozinha':{
            if(k==='granite'){
                const {a,b,cx,cy}=inset(f),x=cx-a/2,y=cy-b/2;
                const slab=0x303339,edge=0x16191d;
                // Quatro faixas deixam o recorte aberto sob a borda da pedra.
                part(0,0,w,y,z-35,z,edge,slab);
                part(0,y+b,w,d-y-b,z-35,z,edge,slab);
                part(0,y,x,b,z-35,z,edge,slab);
                part(x+a,y,w-x-a,b,z-35,z,edge,slab);
                part(0,0,w,24,z,z+85,edge,slab);
                part(0,d-7,w,7,z-6,z,0x53555a);
                // Cuba inox rebaixada, com cantos arredondados e válvula.
                const floor=z-175;
                const rim=(i:number,level:number,shrink:number,square=false)=>{
                    const j=Math.floor(i/4)%4,theta=(j+(i%4)/3)*Math.PI/2;
                    const r=square?0:42;
                    return p(cx+(j===0||j===3?1:-1)*(a/2-r-shrink)+r*Math.cos(theta),
                        cy+(j<2?1:-1)*(b/2-r-shrink)+r*Math.sin(theta),level);
                };
                for(let i=0;i<16;i++){
                    const j=i+1;
                    face(rim(i,z,0,true),rim(j,z,0,true),rim(j,z,0),rim(i,z,0),slab);
                    face(rim(i,z,0),rim(j,z,0),rim(j,floor,18),rim(i,floor,18),metal,.86+.13*Math.sin(i*.5),1.1);
                    face(rim(i,floor,18),rim(j,floor,18),p(cx,cy,floor),p(cx,cy,floor),0x87949a);
                }
                ring(cx,cy,31,31,floor,floor+3,0x525d64);
                ring(cx,cy,21,21,floor+3,floor+4,metal);
                // Parte inferior aparente na bancada suspensa.
                ring(cx,cy,24,24,floor-130,floor,ice);
                ring(cx,cy,36,36,floor-156,floor-88,ice);
                part(cx-21,0,42,cy,floor-120,floor-78,ice);
                for(const support of [w*.09,w*.91]){
                    part(support-12,0,24,24,z-235,z-35,metal);
                    part(support-12,0,24,d*.69,z-59,z-35,metal);
                }
                // Bica alta curvada, com canopla, comando e arejador.
                const start=70,r=Math.min(113,(cy-start)/2),h=z+175;
                ring(cx,start,34,34,z,z+14,ice);
                ring(cx,start,19,19,z+14,h,ice);
                part(cx,start-12,55,24,z+53,z+77,ice);
                part(cx+42,start-10,12,20,z+55,z+122,ice);
                function tube(i:number,j:number){
                    const t=i*Math.PI/10,u=j*Math.PI/3,R=r+12*Math.cos(u);
                    return p(cx+12*Math.sin(u),start+r-R*Math.cos(t),h+R*Math.sin(t));
                }
                for(let i=0;i<10;i++) for(let j=0;j<6;j++)
                    face(tube(i,j),tube(i+1,j),tube(i+1,j+1),tube(i,j+1),ice,.91+.08*Math.cos(j));
                ring(cx,start+2*r,15,15,h-22,h+3,metal);
                return;
            }
            if(k!=='single'){
                part(.02*w,0,.96*w,.96*d,55,z-30,oak);
                for(let i=1;i<Math.ceil(w/600);i++) part(w*i/Math.ceil(w/600),.96*d,5,2,55,z-30,0x835b40);
            }
            part(0,0,w,d,z-32,z,k==='single'?metal:0xc6b6a3);
            for(const mid of k==='double'?[.29,.71]:[k==='right'?.76:.24]){
                const a=Math.min(w*.18,220),b=Math.min(d*.32,205);
                part(mid*w-a,.54*d-b,2*a,2*b,z,z+5,metal);
                part(mid*w-a*.91,.54*d-b*.91,a*1.82,b*1.82,z+5,z+8,dark,0x78959e);
                part(mid*w-12,.54*d-12,24,24,z+8,z+10,dark);
            }
            if(k==='single') for(let i=1;i<=5;i++) part(.52*w,d*i/6,.4*w,d*.025,z,z+6,dark,0xd9e4e5);
        }
    }
}
