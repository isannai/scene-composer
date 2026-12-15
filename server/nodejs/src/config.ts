import path from 'node:path';
import fs from 'node:fs';

export const DATA_DIR = path.resolve(process.env.DATA_DIR || './data');
export const PORT = Number(process.env.PORT || 5181);
export const WEB_DIR = process.env.WEB_DIR ? path.resolve(process.env.WEB_DIR) : '';

for (const d of [DATA_DIR, path.join(DATA_DIR, 'works'), path.join(DATA_DIR, 'jobs')]) fs.mkdirSync(d, { recursive: true });

/** 안쪽 경로인지 (../ 로 밖으로 나가는 요청 막기) */
export const inside = (root: string, p: string) => p === root || p.startsWith(root + path.sep);
