import { type Plugin } from 'vite';
import path from 'node:path';
import fs from 'node:fs';

const htmlMultiPagePlugin = (isProd: boolean, PagesConfig: any): Plugin => {
    return {
        name: 'html-multi-page',
        apply: 'build',
        
        generateBundle(options, bundle) {
            const projectRoot = process.cwd();
            const pagesToProcess = PagesConfig;
            
            pagesToProcess.forEach((page: any) => {
                const templatePath = path.resolve(projectRoot, 'configs/templates', page.template);
                
                if (!fs.existsSync(templatePath)) {
                    console.error(`模板文件不存在: ${templatePath}`);
                    return;
                }
                
                let html = fs.readFileSync(templatePath, 'utf-8');

                const entryChunk = Object.values(bundle).find(
                    (chunk: any) => chunk.type === 'chunk' && chunk.name === page.name
                ) as any;
                
                // 查找该页面的 CSS 文件
                const cssFiles = Object.values(bundle).filter(
                    (chunk: any) => 
                        chunk.type === 'asset' && 
                        chunk.name?.startsWith(page.name) &&
                        chunk.fileName.endsWith('.css')
                ) as any[];
                
                let scriptPath: string;
                if (isProd) {
                    if (entryChunk && entryChunk.fileName) {
                        scriptPath = `/${entryChunk.fileName}`;
                    } else {
                        scriptPath = `/static/js/${page.name}.js`;
                    }
                } else {
                    scriptPath = `/${page.entry}`;
                }
                
                let result = html
                    .replace(/<%= title %>/g, page.title)
                    .replace(/<%= pageName %>/g, page.name)
                    .replace(/<title>.*?<\/title>/, `<title>${page.title}</title>`)
                    .replace(/<div id=".*?-root"><\/div>/, `<div id="${page.name}-root"></div>`)
                    .replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/, `<script type="module" src="${scriptPath}"></script>`)
                    .replace(/<%= injectScript %>/g, `<script type="module" src="${scriptPath}"></script>`);
                
                const cssLinks = cssFiles.map(cssFile => 
                    `<link rel="stylesheet" href="/${cssFile.fileName}">`
                ).join('\n  ');
                
                if (cssLinks) {
                    result = result.replace(
                        /(<\/head>)/,
                        `  ${cssLinks}\n$1`
                    );
                }
                
                const metaTags = (page.meta || [])
                    .map((meta: any) => `<meta name="${meta.name}" content="${meta.content}">`)
                    .join('\n  ');
                
                if (metaTags) {
                    result = result.replace(
                        /(<title>.*?<\/title>)/,
                        `$1\n  ${metaTags}`
                    );
                }
                
                console.log(`生成页面: ${page.filename}, 脚本: ${scriptPath}, CSS文件: ${cssFiles.length}个`);
                
                this.emitFile({
                    type: 'asset',
                    fileName: page.filename,
                    source: result
                });
            });
        }
    };
};

export default htmlMultiPagePlugin;