import { type Plugin } from 'vite';
import path from 'node:path';
import fs from 'node:fs';
import PagesConfig, { defaultInjectConfig } from '../../configs/pages';

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.less', '.scss', '.sass'];
const FORCE_INJECT_CSS = ['normalize.css'];

const isSourceFile = (filePath: string): boolean => {
    return SOURCE_EXTENSIONS.some(ext => filePath.endsWith(ext));
};

const isExternalResource = (filePath: string): boolean => {
    return filePath.startsWith('http://') || 
           filePath.startsWith('https://') || 
           filePath.startsWith('//');
};

const isNodeModuleResource = (filePath: string): boolean => {
    return filePath.includes('node_modules/');
};

const getSourceEntryName = (filePath: string): string => {
    const baseName = path.basename(filePath).replace(/\.[^/.]+$/, "");
    return `global-inject-${baseName}`;
};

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
                    console.error(`\n【构建错误】: 模板文件不存在 -> ${templatePath}`);
                    throw new Error(`模板文件缺失：${templatePath}`);
                }
                
                let html = fs.readFileSync(templatePath, 'utf-8');

                const entryChunk = Object.values(bundle).find(
                    (chunk: any) => chunk.type === 'chunk' && chunk.name === page.name
                ) as any;
                
                const cssFiles = Object.values(bundle).filter(
                    (chunk: any) => 
                        chunk.type === 'asset' && 
                        chunk.fileName.endsWith('.css') &&
                        (chunk.name?.startsWith(page.name) || 
                         chunk.name?.includes('global') || 
                         chunk.name?.includes('normalize'))
                ) as any[];
                
                let scriptPath: string;
                if (isProd) {
                    if (entryChunk && entryChunk.fileName) {
                        scriptPath = `/${entryChunk.fileName}`;
                    } else {
                        console.warn(`【构建警告】: 页面 ${page.name} 未找到入口 chunk，使用默认路径`);
                        scriptPath = `/static/js/${page.name}-[hash].js`;
                    }
                } else {
                    scriptPath = `/${page.entry.startsWith('/') ? page.entry.slice(1) : page.entry}`;
                }

                const { inject = {} } = page;
                const {
                    js = [],
                    css = [],
                    disableDefaultAdapt = false
                } = inject as any;

                const finalInjectJs = disableDefaultAdapt 
                    ? [...js]
                    : [...defaultInjectConfig.js, ...js];
                
                const finalInjectCss = [
                    ...FORCE_INJECT_CSS,
                    ...(disableDefaultAdapt ? css : [...defaultInjectConfig.css, ...css])
                ];

                const resourceTags: string[] = [];
                for (const cssPath of finalInjectCss) {
                    let href = cssPath;
                    
                    if (isExternalResource(cssPath)) {
                        href = cssPath;
                    } else if (isNodeModuleResource(cssPath)) {
                        href = `/${cssPath}`;
                    } else if (isSourceFile(cssPath)) {
                        // 查找编译后的 CSS 文件
                        const entryName = getSourceEntryName(cssPath);
                        const builtAsset = Object.values(bundle).find((asset: any) => 
                            asset.type === 'asset' && 
                            asset.fileName.includes(entryName) && 
                            asset.fileName.endsWith('.css')
                        );
                        if (builtAsset) {
                            href = `/${builtAsset.fileName}`;
                        } else {
                            console.warn(`【构建警告】: 未找到编译后的 CSS 文件: ${cssPath}`);
                            href = `/${cssPath}`;
                        }
                    } else {
                        href = `/${cssPath}`;
                    }

                    const resourceType = isExternalResource(cssPath) ? 'external' : 
                                       isNodeModuleResource(cssPath) ? 'node-module' : 
                                       isSourceFile(cssPath) ? 'source' : 'static';

                    resourceTags.push(`<link rel="stylesheet" href="${href}" data-global-inject="true" data-resource-type="${resourceType}">`);
                }

                for (const jsPath of finalInjectJs) {
                    let src = jsPath;
                    const isSource = isSourceFile(jsPath);
                    
                    if (isExternalResource(jsPath)) {
                        src = jsPath;
                    } else if (isNodeModuleResource(jsPath)) {
                        src = `/${jsPath}`;
                    } else if (isSource) {
                        const entryName = getSourceEntryName(jsPath);
                        const builtChunk = Object.values(bundle).find((chunk: any) => 
                            chunk.type === 'chunk' && 
                            (chunk.facadeModuleId?.includes(entryName) || chunk.name?.includes(entryName))
                        );
                        if (builtChunk) {
                            src = `/${builtChunk.fileName}`;
                        } else {
                            console.warn(`【构建警告】: 未找到编译后的 JS 文件: ${jsPath}`);
                            src = `/${jsPath}`;
                        }
                    } else {
                        src = `/${jsPath}`;
                    }

                    const scriptType = isSource ? 'module' : 'text/javascript';
                    const resourceType = isExternalResource(jsPath) ? 'external' : 
                                       isNodeModuleResource(jsPath) ? 'node-module' : 
                                       isSource ? 'source' : 'static';

                    resourceTags.push(`<script src="${src}" type="${scriptType}" data-global-inject="true" data-resource-type="${resourceType}"></script>`);
                }

                let result = html
                    .replace(/<%= title %>/g, page.title)
                    .replace(/<%= pageName %>/g, page.name)
                    .replace(/<title>.*?<\/title>/, `<title>${page.title}</title>`)
                    .replace(/<div id=".*?-root"><\/div>/g, `<div id="${page.name}-root"></div>`)
                    .replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/g, `<script type="module" src="${scriptPath}"></script>`)
                    .replace(/<%= injectScript %>/g, `<script type="module" src="${scriptPath}"></script>`);

                if (resourceTags.length > 0) {
                    result = result.replace(/<\/head>/, `    ${resourceTags.join('\n    ')}\n  </head>`);
                }

                const cssLinks = cssFiles.map(cssFile => 
                    `<link rel="stylesheet" href="/${cssFile.fileName}">`
                ).join('\n    ');
                
                if (cssLinks) {
                    result = result.replace(
                        /(<\/head>)/,
                        `    ${cssLinks}\n  $1`
                    );
                }
                
                if (page.meta?.length) {
                    const metaTags = page.meta
                        .map((meta: any) => `<meta name="${meta.name}" content="${meta.content}">`)
                        .join('\n    ');
                    result = result.replace(
                        /(<title>.*?<\/title>)/,
                        `$1\n    ${metaTags}`
                    );
                }
                
                console.log(`【构建页面】: ${page.filename}`);
                console.log(`  - 入口脚本: ${scriptPath}`);
                console.log(`  - 页面CSS: ${cssFiles.length}个`);
                console.log(`  - 注入资源: ${finalInjectJs.length} JS + ${finalInjectCss.length} CSS`);
                
                this.emitFile({
                    type: 'asset',
                    fileName: page.filename,
                    source: result,
                });
            });
        }
    };
};

export default htmlMultiPagePlugin;
