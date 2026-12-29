import {build} from 'esbuild';
import {readFileSync} from 'node:fs';

await build({
    entryPoints:['index.ts'],bundle:true,minify:true,format:'iife',target:'es2022',
    outfile:'../public/assets/editor.js',
    banner:{js:'/*!\n'+readFileSync('node_modules/konva/LICENSE','utf8')+'\n*/'}
});

await build({
    entryPoints:['visita.ts'],bundle:true,minify:true,format:'esm',target:'es2022',
    outfile:'../public/assets/visita.js'
});
