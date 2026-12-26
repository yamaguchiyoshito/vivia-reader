// One anonymous transport for the public Reader project. No account or write paths.
import {createPublicReader} from '../packages/knowledge/core/cosense/node/public-reader.mjs';
import {fetchLines,publicPagePath} from '../packages/knowledge/core/cosense/public-page.js';

const project='vivia';
export const {fetchJSON,listPages,listLinks}=createPublicReader({
  project,userAgent:'vivia-reader-seed-sync/1.0'
});
export const libraryLines=(page,get)=>fetchLines(page,{project,get});
export const seedDetailPath=title=>publicPagePath(project,title);
