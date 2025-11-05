// plugins/dev/devMultiPagePlugin.ts
import { type Plugin } from 'vite';
import path from 'node:path';
import fs from 'fs';

const devMultiPagePlugin = (pagesToProcess: any, isAllPages: boolean = false): Plugin => {
    let serverUrl: string = '';
    
    return {
        name: 'dev-multi-page-plugin',
        apply: 'serve',
        
        configResolved(config) {
            // 获取服务器配置
            const port = config.server?.port || 3001;
            const host = config.server?.host;
            serverUrl = `http://localhost:${port}`;
        },
        
        configureServer(server) {
            const projectRoot = process.cwd();
            server.httpServer?.once('listening', () => {
                console.log('\n【开发服务器已启动！】');
                console.log('【可用页面】:');
                
                pagesToProcess.forEach((page: any, index: number) => {
                    console.log(`   【${page.title}】`);
                    console.log(`     直接访问: ${serverUrl}/${page.name}`);
                    console.log(`     SPA路由: ${serverUrl}/${page.name}`);
                    console.log(`     启动命令： pnpm run dev:page ${page.name}`);
                    console.log('');
                });
                
                if (isAllPages) {
                    console.log('【提示 TIPS】:');
                    console.log('   • 使用 SPA 路由体验完整的前端路由功能');
                    console.log('   • 每个页面都是独立的单页应用');
                    console.log('   • 支持页面内的前端路由导航\n');
                } else {
                    console.log('【当前调试页面 CURRENTPAGES】:', pagesToProcess[0]?.title);
                    console.log('   • 专注于当前页面的开发调试');
                    console.log('   • 使用 pnpm run dev:all 启动所有页面\n');
                }
                
                console.log('【网络地址】:');
                console.log(`   Local: ${serverUrl}/`);
                Object.keys(require('os').networkInterfaces()).forEach((interfaceName) => {
                    require('os').networkInterfaces()[interfaceName]?.forEach((iface: any) => {
                        if (iface.family === 'IPv4' && !iface.internal) {
                            console.log(`   Network: http://${iface.address}:${serverUrl.split(':').pop()}/`);
                        }
                    });
                });
                console.log('');
            });
            
            server.middlewares.use((req, res, next) => {
                const url = req.url;
                if (!url) {
                    return next();
                }

                let page: any = null;
                
                if (url.endsWith('.html')) {
                    page = pagesToProcess.find((p: any) => url === `/${p.filename}`);
                } else {
                    const pageName = url.split('/')[1];
                    page = pagesToProcess.find((p: any) => p.name === pageName);
                    
                    if (page && !url.includes('.')) {
                        req.url = `/${page.filename}`;
                        page = pagesToProcess.find((p: any) => p.filename === page.filename);
                    }
                }

                if (page) {
                    const templatePath = path.resolve(projectRoot, 'configs/templates', page.template);
                    if (!fs.existsSync(templatePath)) {
                        console.error(`【模板文件不存在】: ${templatePath}`);
                        return next();
                    }
                    
                    let html = fs.readFileSync(templatePath, 'utf-8');
                    
                    html = html
                        .replace(/<%= title %>/g, page.title)
                        .replace(/<%= pageName %>/g, page.name)
                        .replace(/<script[^>]*src="[^"]*"[^>]*><\/script>/, 
                            `<script type="module" src="/${page.entry.startsWith('/') ? page.entry.slice(1) : page.entry}"></script>`)
                        .replace(/<%= injectScript %>/g, 
                            `<script type="module" src="/${page.entry}"></script>`);
                    
                    const metaTags = (page.meta || [])
                        .map((meta: any) => `<meta name="${meta.name}" content="${meta.content}">`)
                        .join('\n  ');
                    
                    if (metaTags) {
                        html = html.replace(
                            /(<title>.*?<\/title>)/,
                            `$1\n  ${metaTags}`
                        );
                    }
                    
                    res.setHeader('Content-Type', 'text/html');
                    res.end(html);
                    return;
                }
                
                next();
            });
        }
    };
};

export default devMultiPagePlugin;