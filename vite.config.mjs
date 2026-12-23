import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';
import {vueTemplates} from './build/precompile-templates.mjs';
import {META_POLICY} from './security-policy.mjs';

export default defineConfig({
  plugins:[vueTemplates(),{
    name:'cube-static-security-policy',
    apply:'build',
    configResolved(config){
      if(config.env.VITE_STATIC_PREVIEW==='true')throw Error('STATIC_PREVIEW_USE_SEPARATE_SITE_BUILD');
    },
    transformIndexHtml(){
      return [{tag:'meta',attrs:{'http-equiv':'Content-Security-Policy',content:META_POLICY},injectTo:'head-prepend'}];
    }
  }],
  build:{
    rolldownOptions:{input:{
      admin:fileURLToPath(new URL('./admin.html',import.meta.url)),
      academy:fileURLToPath(new URL('./index.html',import.meta.url)),
      impressum:fileURLToPath(new URL('./impressum.html',import.meta.url)),
      datenschutz:fileURLToPath(new URL('./datenschutz.html',import.meta.url))
    }}
  },
  define:{
    __VUE_OPTIONS_API__:true,
    __VUE_PROD_DEVTOOLS__:false,
    __VUE_PROD_HYDRATION_MISMATCH_DETAILS__:false
  }
});
