import type {Layer} from './esquadrias';
import type {Scene} from './maquete';

export type Camera={x:number,y:number,z:number,yaw:number,pitch:number,distance:number};
export type View={draw:(camera:Camera,roof:boolean,layer?:Layer)=>void,dispose:()=>void};
const near=.025,far=12000;
export const lens=1.7;
export function basis(cam:Camera,aspect:number){
    const c=Math.cos(cam.yaw),s=Math.sin(cam.yaw),p=Math.cos(cam.pitch),q=Math.sin(cam.pitch);
    // Profundidade positiva na direção do olhar. No modo órbita, o alvo está
    // no centro da câmera. Dentro de um cômodo, distance é zero.
    const scale=cam.distance?lens:Math.min(1.24,Math.max(.76,aspect*1.25));
    return {eye:[cam.x,cam.y,cam.z],offset:cam.distance,
        right:[c*scale/aspect,0,-s*scale/aspect],up:[-s*q*scale,p*scale,-c*q*scale],front:[-s*p,-q,-c*p]};
}

export const vertex=`#version 300 es
layout(location=0) in vec3 world;
layout(location=1) in vec3 tint;
uniform vec3 eye, rightAxis, upAxis, front;
uniform float offset;
out vec3 color;
void main(){
    vec3 p=world-eye;
    float d=dot(p,front)+offset;
    // Afastar o plano próximo na órbita preserva detalhes finos do piso.
    float n=clamp(offset*0.015,${near},2.0);
    float f=${far}.0;
    gl_Position=vec4(dot(p,rightAxis),dot(p,upAxis),(d*(f+n)-2.0*n*f)/(f-n),d);
    color=tint/255.0;
}`;
export const fragment=`#version 300 es
precision mediump float;
in vec3 color;
uniform float opacity;
out vec4 outputColor;
void main(){outputColor=vec4(color*opacity,opacity);}`;

export function graphics(canvas:HTMLCanvasElement,scene:Scene):View|null {
    const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,premultipliedAlpha:true});
    if(!gl) return null;
    const program=gl.createProgram()!,buffer=gl.createBuffer()!,dynamic=gl.createBuffer()!;
    let previous:Layer|undefined;
    const dispose=()=>{
        gl.useProgram(null);gl.deleteBuffer(buffer);gl.deleteBuffer(dynamic);gl.deleteProgram(program);
        if(!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
    try{
        for(const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
            const shader=gl.createShader(kind)!;
            gl.shaderSource(shader,src);gl.compileShader(shader);gl.attachShader(program,shader);gl.deleteShader(shader);
        }
        gl.linkProgram(program);
        if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('WebGL');
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.bufferData(gl.ARRAY_BUFFER,scene.body.byteLength+scene.roof.byteLength+scene.preview.byteLength+scene.panes.byteLength,gl.STATIC_DRAW);
        gl.bufferSubData(gl.ARRAY_BUFFER,0,scene.body);
        if(scene.roof.length) gl.bufferSubData(gl.ARRAY_BUFFER,scene.body.byteLength,scene.roof);
        const start=(scene.body.length+scene.roof.length)/6;
        const panes=start+scene.preview.length/6;
        if(scene.panes.length) gl.bufferSubData(gl.ARRAY_BUFFER,panes*24,scene.panes);
        if(scene.preview.length) gl.bufferSubData(gl.ARRAY_BUFFER,start*24,scene.preview);
        const bind=(buf:WebGLBuffer)=>{
            gl.bindBuffer(gl.ARRAY_BUFFER,buf);
            for(const i of [0,1]){
                gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,12*i);
            }
        };
        const alpha=gl.getUniformLocation(program,'opacity');
        gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.enable(gl.DEPTH_TEST);
        if(gl.getError()!==gl.NO_ERROR) throw Error('WebGL');
        const [eye,right,up,front,offset]=['eye','rightAxis','upAxis','front','offset'].map(n=>gl.getUniformLocation(program,n));
        return {dispose,draw(cam,roof,layer){
            const v=basis(cam,canvas.width/canvas.height);
            gl.viewport(0,0,canvas.width,canvas.height);
            gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
            gl.uniform3fv(eye,v.eye);gl.uniform3fv(right,v.right);gl.uniform3fv(up,v.up);
            gl.uniform3fv(front,v.front);gl.uniform1f(offset,v.offset);
            bind(buffer);gl.uniform1f(alpha,1);
            gl.drawArrays(gl.TRIANGLES,0,(scene.body.length+(roof?scene.roof.length:0))/6);
            if(!layer&&scene.preview.length) gl.drawArrays(gl.TRIANGLES,start,scene.preview.length/6);
            if(layer){
                bind(dynamic);
                if(layer!==previous){
                    gl.bufferData(gl.ARRAY_BUFFER,layer.mesh,gl.DYNAMIC_DRAW);
                    previous=layer;
                }
                gl.drawArrays(gl.TRIANGLES,0,layer.glass);
            }
            if(layer||scene.panes.length){
                gl.enable(gl.BLEND);gl.uniform1f(alpha,.32);
                if(layer) gl.drawArrays(gl.TRIANGLES,layer.glass,layer.mesh.length/6-layer.glass);
                if(scene.panes.length){
                    bind(buffer);
                    gl.drawArrays(gl.TRIANGLES,panes,(layer?scene.staticGlass:scene.panes.length)/6);
                }
                gl.disable(gl.BLEND);
            }
        }};
    }catch{dispose();return null;}
}

// Alternativa sem aceleração. Mesmos triângulos e câmera, com menor resolução.
// Recortar antes de dividir pela profundidade evita inversão ao atravessar vãos.
type Point={x:number,y:number,z:number,r:number,g:number,b:number};
function cut(a:Point,b:Point){
    const t=(near-a.z)/(b.z-a.z);
    return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:near,
        r:a.r+(b.r-a.r)*t,g:a.g+(b.g-a.g)*t,b:a.b+(b.b-a.b)*t};
}
export function software(canvas:HTMLCanvasElement,scene:Scene):View{
    const ctx=canvas.getContext('2d')!;
    let image:ImageData|undefined,depth=new Float32Array(0);
    function draw(cam:Camera,roof:boolean,layer?:Layer){
        const {width:w,height:h}=canvas;
        if(!image||image.width!==w||image.height!==h){
            image=ctx.createImageData(w,h);depth=new Float32Array(w*h);
        }
        const data=image.data;
        data.fill(0);depth.fill(0);
        const {right,front,up,eye,offset}=basis(cam,w/h);
        function point(m:Float32Array,i:number){
            const x=m[i]-eye[0],y=m[i+1]-eye[1],z=m[i+2]-eye[2];
            return {x:x*right[0]+z*right[2],y:x*up[0]+y*up[1]+z*up[2],
                z:x*front[0]+y*front[1]+z*front[2]+offset,r:m[i+3],g:m[i+4],b:m[i+5]};
        }
        let pane=false;
        function triangle(a:Point,b:Point,c:Point){
            const ax=(1+a.x/a.z)*w/2,ay=(1-a.y/a.z)*h/2;
            const bx=(1+b.x/b.z)*w/2,by=(1-b.y/b.z)*h/2;
            const cx=(1+c.x/c.z)*w/2,cy=(1-c.y/c.z)*h/2;
            const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
            if(Math.abs(det)<.001) return;
            const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(w-1,Math.max(ax,bx,cx));
            const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(h-1,Math.max(ay,by,cy));
            for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++){
                const u=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/det;
                if(u<-.000001) continue;
                const v=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/det;
                if(v<-.000001||u+v>1.000001) continue;
                const l=u/a.z,m=v/b.z,n=(1-u-v)/c.z,d=l+m+n,i=y*w+x;
                if(d<=depth[i]) continue;
                depth[i]=d;
                if(pane){
                    const mix=data[4*i+3] ? .68 : 0;
                    data[4*i]=mix*data[4*i]+(1-mix)*a.r;
                    data[4*i+1]=mix*data[4*i+1]+(1-mix)*a.g;
                    data[4*i+2]=mix*data[4*i+2]+(1-mix)*a.b;
                    data[4*i+3]=mix?255:82;
                    continue;
                }
                data[4*i]=(a.r*l+b.r*m+c.r*n)/d;
                data[4*i+1]=(a.g*l+b.g*m+c.g*n)/d;
                data[4*i+2]=(a.b*l+b.b*m+c.b*n)/d;
                data[4*i+3]=255;
            }
        }
        const meshes=roof?[scene.body,scene.roof]:[scene.body];
        if(layer) meshes.push(layer.mesh);
        else if(scene.preview.length) meshes.push(scene.preview);
        if(scene.panes.length) meshes.push(scene.panes);
        for(const m of meshes){
            const limit=layer&&m===scene.panes?scene.staticGlass:m.length;
            for(let i=0;i<limit;i+=18){
                pane=m===scene.panes||!!layer&&m===layer.mesh&&i>=layer.glass*6;
                const a=point(m,i),b=point(m,i+6),c=point(m,i+12);
                if(a.z>=near&&b.z>=near&&c.z>=near){triangle(a,b,c);continue;}
                if(a.z<near&&b.z<near&&c.z<near) continue;
                const points:Point[]=[];
                let prev=c;
                for(const next of [a,b,c]){
                    if((prev.z>=near)!==(next.z>=near)) points.push(cut(prev,next));
                    if(next.z>=near) points.push(next);
                    prev=next;
                }
                for(let j=2;j<points.length;j++) triangle(points[0],points[j-1],points[j]);
            }
        }
        ctx.putImageData(image,0,0);
    }
    return {draw,dispose(){image=undefined;depth=new Float32Array(0);}};
}
