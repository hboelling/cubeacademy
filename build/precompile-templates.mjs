import {parseAst} from 'vite';
import {compileTemplate} from 'vue/compiler-sfc';
import {relative} from 'node:path';

function* walk(node) {
  if (!node || typeof node !== 'object') return;
  if (node.type) yield node;
  for (const value of Object.values(node)) {
    if (value && typeof value === 'object') yield* walk(value);
  }
}

// Only static component templates are allowed. Never evaluate source code to
// obtain a template. The virtual modules contain Vue's generated render code.
export function precompileTemplates(source, filename) {
  const found = [];
  for (const node of walk(parseAst(source))) {
    if (node.type !== 'Property' || node.key?.name !== 'template' && node.key?.value !== 'template') continue;
    const value = node.value;
    const template = !node.computed && !node.method && (
      value.type === 'Literal' && typeof value.value === 'string' ? value.value :
      value.type === 'TemplateLiteral' && value.expressions.length === 0 ? value.quasis[0].value.cooked : null
    );
    if (typeof template !== 'string') throw Error('Static Vue template required: ' + filename);
    const result = compileTemplate({source:template, filename, id:'cube', compilerOptions:{hoistStatic:true}});
    if (result.errors.length) throw Error(filename + ': ' + result.errors.map(e=>e.message || e).join('; '));
    found.push({start:node.start, end:node.end, code:result.code});
  }
  return found;
}

export function vueTemplates() {
  const virtual = new Map(), prefix = 'virtual:cube-render/';
  return {
    name:'cube-precompiled-vue',
    enforce:'pre',
    resolveId(id) { if (id.startsWith(prefix)) return '\0' + id; },
    load(id) { return virtual.get(id); },
    transform(source,id) {
      const file = id.replaceAll('\\','/');
      if (!file.includes('/src/') || !file.endsWith('.js') || !source.includes('template')) return;
      const entries = precompileTemplates(source,id);
      if (!entries.length) return;
      let transformed = source;
      const imports = entries.map((entry,i)=>{
        const key = prefix + relative(process.cwd(),id).replaceAll('\\','/') + '/' + i;
        virtual.set('\0'+key,entry.code);
        return 'import {render as __cubeRender'+i+'} from '+JSON.stringify(key)+';';
      });
      for (let i=entries.length-1;i>=0;i--) {
        const {start,end}=entries[i];
        transformed=transformed.slice(0,start)+'render:__cubeRender'+i+transformed.slice(end);
      }
      return {code:imports.join('\n')+'\n'+transformed,map:null};
    }
  };
}
