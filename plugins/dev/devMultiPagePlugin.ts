import { type Plugin } from 'vite';
import path from 'node:path';
import fs from 'fs';
import os from 'os';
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

const devMultiPagePlugin = (pagesToProcess: any, isAllPages: boolean = false): Plugin => {
    let serverUrl: string = '';
    const firstPage = pagesToProcess.length > 0 ? pagesToProcess[0] : null;
    
    const cleanPageName = (name: string): string => {
        return name.trim().replace(/["']/g, '');
    };

    const getInjectResources = (page: any) => {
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

        return { js: finalInjectJs, css: finalInjectCss };
    };

    const generateResourceTags = (resources: { js: string[], css: string[] }) => {
        const tags: string[] = [];
        
        // 处理 CSS 资源
        for (const cssPath of resources.css) {
            let href = cssPath;
            let resourceType = 'static';
            
            if (isExternalResource(cssPath)) {
                href = cssPath;
                resourceType = 'external';
            } else if (cssPath === 'normalize.css') {
                // 直接使用相对路径到 node_modules
                href = '/node_modules/normalize.css/normalize.css';
                resourceType = 'node-module';
            } else if (isSourceFile(cssPath)) {
                href = `/${cssPath}`;
                resourceType = 'source';
            } else {
                href = `/${cssPath}`;
                resourceType = 'static';
            }

            tags.push(`<link rel="stylesheet" href="${href}" data-global-inject="true" data-resource-type="${resourceType}">`);
        }

        // 处理 JS 资源
        for (const jsPath of resources.js) {
            let src = jsPath;
            const isSource = isSourceFile(jsPath);
            let resourceType = 'static';
            
            if (isExternalResource(jsPath)) {
                src = jsPath;
                resourceType = 'external';
            } else if (isNodeModuleResource(jsPath)) {
                // node_modules 中的 JS
                src = `/node_modules/${jsPath.replace(/^.*?node_modules\//, '')}`;
                resourceType = 'node-module';
            } else if (isSource) {
                // 源码 JS/TS 文件
                src = `/${jsPath}`;
                resourceType = 'source';
            } else {
                // 静态 JS 文件
                src = `/${jsPath}`;
                resourceType = 'static';
            }

            const scriptType = isSource ? 'module' : 'text/javascript';
            tags.push(`<script src="${src}" type="${scriptType}" data-global-inject="true" data-resource-type="${resourceType}"></script>`);
        }

        return tags.join('\n    ');
    };

    // 这里的发现需要和官方脚手架在开发环境下生成的内容进行对比，真他妈坑，艹
    const generateViteDevScripts = () => {
        return `
    <script type="module">
        import { injectIntoGlobalHook } from "/@react-refresh";
        injectIntoGlobalHook(window);
        window.$RefreshReg$ = () => {};
        window.$RefreshSig$ = () => (type) => type;
    </script>
    <script type="module" src="/@vite/client"></script>`;
    }; 
    
    return {
        name: 'dev-multi-page-plugin',
        apply: 'serve',
        
        configResolved(config) {
            const port = config.server?.port || 3001;
            serverUrl = `http://localhost:${port}`;
        },
        
        configureServer(server) {
            server.httpServer?.once('listening', () => {
                console.log('\n  开发服务器启动成功！');
                console.log('----------------------------------------');
                
                if (isAllPages) {
                    console.log('\n  可用页面列表:');
                    pagesToProcess.forEach((page: any, index: number) => {
                        console.log(`  ${index + 1}. ${page.title}`);
                        console.log(`          简化访问: ${serverUrl}/${page.name}`);
                        console.log(`          直接访问: ${serverUrl}/${page.filename}`);
                        
                        const resources = getInjectResources(page);
                        if (resources.js.length > 0 || resources.css.length > 0) {
                            console.log(`          注入资源: ${resources.js.length} JS + ${resources.css.length} CSS`);
                        }
                        
                        if (index < pagesToProcess.length - 1) {
                            console.log('');
                        }
                    });
                } 
                else if (firstPage) {
                    console.log('\n   当前调试页面:');
                    console.log(`  • 标题: ${firstPage.title}`);
                    console.log(`  • 简化访问: ${serverUrl}/${firstPage.name}`);
                    console.log(`  • 直接访问: ${serverUrl}/${firstPage.filename}`);
                    
                    const resources = getInjectResources(firstPage);
                    if (resources.js.length > 0 || resources.css.length > 0) {
                        console.log(`  • 注入资源: ${resources.js.length} JS + ${resources.css.length} CSS`);
                    }
                }

                console.log('\n   快捷操作:');
                if (isAllPages) {
                    console.log('  • 调试单个页面: pnpm run dev:page [页面名称] (如: pnpm run dev:page home)');
                }
                else {
                    console.log('  • 启动所有页面: pnpm run dev:all');
                }

                console.log('\n   访问地址:');
                console.log(`  • 本地: ${serverUrl}`);
                
                const networkIps = Object.values(os.networkInterfaces())
                    .flatMap(ifaces => ifaces || [])
                    .filter(iface => iface.family === 'IPv4' && !iface.internal)
                    .map(iface => iface.address);
                
                if (networkIps.length > 0) {
                    console.log(`  • 网络: http://${networkIps[0]}:${serverUrl.split(':').pop()}`);
                    if (networkIps.length > 1) {
                        console.log(`  • 其他IP: ${networkIps.slice(1).join(', ')}`);
                    }
                }

                console.log('\n----------------------------------------');
                console.log('   开发模式已就绪，修改文件将自动热更新！\n');
            });

            server.middlewares.use((req, res, next) => {
                const url = req.url;
                if (!url) {
                    return next();
                }

                if (!url.includes('.') && !url.startsWith('/@vite/') && 
                    !url.startsWith('/src/') && !url.startsWith('/node_modules/')) {
                    
                    let pageName = url.split('/')[1] || 'home';
                    pageName = cleanPageName(pageName);
                    
                    const page = pagesToProcess.find((p: any) => p.name === pageName);
                    if (page) {
                        req.url = `/${page.filename}`;
                        console.log(`  路由重写: ${url} -> ${req.url}`);
                    }
                }
                next();
            });

            server.middlewares.use((req, res, next) => {
                const url = req.url;
                if (!url || !url.endsWith('.html')) {
                    return next();
                }

                const filename = url.split('/').pop();
                const page = pagesToProcess.find((p: any) => p.filename === filename);
                
                if (page) {
                    const projectRoot = process.cwd();
                    const templatePath = path.resolve(projectRoot, 'configs/templates', page.template);
                    
                    if (!fs.existsSync(templatePath)) {
                        console.error(`   模板文件不存在: ${templatePath}`);
                        return next();
                    }
                    
                    let html = fs.readFileSync(templatePath, 'utf-8');
                    const entryPath = page.entry.startsWith('/') ? page.entry.slice(1) : page.entry;
                    const scriptSrc = `/${entryPath}`;

                    const injectResources = getInjectResources(page);
                    const resourceTags = generateResourceTags(injectResources);
                    const viteDevScripts = generateViteDevScripts();

                    html = html
                        .replace(/<%= title %>/g, page.title)
                        .replace(/<%= pageName %>/g, page.name)
                        .replace(/<%= injectScript %>/g, `<script type="module" src="${scriptSrc}"></script>`)
                        .replace(/<\/head>/, `    ${resourceTags}\n  </head>`);
                    
                    html = html.replace(
                        /<head>/,
                        `<head>${viteDevScripts}`
                    );

                    if (page.meta?.length) {
                        const metaTags = page.meta
                            .map((meta: any) => `<meta name="${meta.name}" content="${meta.content}">`)
                            .join('\n    ');
                        html = html.replace(
                            /(<title>.*?<\/title>)/,
                            `$1\n    ${metaTags}`
                        );
                    }

                    if (injectResources.js.length > 0 || injectResources.css.length > 0) {
                        console.log(`【页面生成】${page.name} - 注入 ${injectResources.js.length} JS + ${injectResources.css.length} CSS`);
                    }

                    res.setHeader('Content-Type', 'text/html');
                    res.end(html);
                    return;
                }
                
                next();
            });

            const allInjectPaths = pagesToProcess.flatMap((page: any) => {
                const { inject = {} } = page;
                const { js = [], css = [], disableDefaultAdapt = false } = inject;
                return [
                    ...(disableDefaultAdapt ? js : [...defaultInjectConfig.js, ...js]),
                    ...(disableDefaultAdapt ? css : [...defaultInjectConfig.css, ...css]),
                ];
            });

            const watchedFiles = allInjectPaths
                .filter((path: string) => 
                    isSourceFile(path) && 
                    !isExternalResource(path) &&
                    !isNodeModuleResource(path) &&
                    fs.existsSync(path)
                );

            if (watchedFiles.length > 0) {
                watchedFiles.forEach((filePath: any) => {
                    const absolutePath = path.resolve(server.config.root, filePath);
                    server.watcher.add(absolutePath);
                });
                console.log(`【开发插件】监听 ${watchedFiles.length} 个注入文件`);
            }
        }
    };
};

export default devMultiPagePlugin;
