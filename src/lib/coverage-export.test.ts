// @vitest-environment node
import { it, expect, vi } from 'vitest';
import worker from '../../public/cloudflare-worker-j2lprint.js';
import paths from '../test/coverage-export.json';
import pages from '../seo/generated/pages.json';
import products from '../seo/generated/products.json';
import { catalogAliases } from '../../scripts/seo/catalog-aliases';
import { RETIRED_PRODUCT_REDIRECTS } from '../config/retired-product-redirects';
import { SAMPLE_CATEGORIES } from '../seo/unmapped-samples';
it('toutes les 573 URL de l’export sont présentes ou redirigées vers une page réelle', async () => {
 vi.stubGlobal('caches',{default:{match:vi.fn(),put:vi.fn().mockResolvedValue(undefined)}});
 const aliases=catalogAliases(pages as any);
 vi.stubGlobal('fetch',vi.fn(async(request:Request)=>{
  const path=new URL(request.url).pathname.replace(/\/index.html$/,'');
  const canonical=aliases[path]?.canonicalPath || path;
  return new Response(`<html><head><link rel="canonical" href="https://j2lprint.fr${canonical}"></head><body>Page</body></html>`,{headers:{'Content-Type':'text/html'}});
 }));
 const counts:Record<string,number>={};
 for(const path of paths){
  const response=await worker.fetch(new Request('https://j2lprint.fr'+path),{}, {waitUntil:()=>{}});
  expect([200,301],path).toContain(response.status);
  counts[response.status]=(counts[response.status]||0)+1;
  if(response.status===301){
   const dest=new URL(response.headers.get('Location')!).pathname;
   expect(dest in pages || dest in products || dest==='/themes/events',path+' → '+dest).toBe(true);
  }
 }
 console.log('Export 573 :',counts);
 vi.unstubAllGlobals();
});
it('les sept références retirées redirigent vers des produits ou rubriques existants',()=>{
 for(const target of Object.values(RETIRED_PRODUCT_REDIRECTS))expect(target in pages || target in products,target).toBe(true);
});
it('les sept références actives sans mapping ont une page et un lien entrant de rubrique',()=>{
 for(const [sku,parent] of Object.entries(SAMPLE_CATEGORIES)){
  expect(`/products/${sku}` in products).toBe(true);
  expect((pages as any)[parent].internalLinks.some((g:any)=>g.links.some((l:any)=>l.path===`/products/${sku}`))).toBe(true);
 }
});
