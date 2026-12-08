import {copyFile} from 'node:fs/promises';
await Promise.all(['scoring.mjs','health.mjs','food-portions.mjs'].map(name=>copyFile(new URL('../core/'+name,import.meta.url),new URL('../public/'+name,import.meta.url))));
