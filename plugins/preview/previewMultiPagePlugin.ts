import { type Plugin } from 'vite';
import path from 'node:path';
import fs from 'fs';
import os from 'os';

const previewMultiPagePlugin = (pagesToProcess: any): Plugin => {
    let serverUrl: string = '';
    let previewPort: number = 4173;

    return {
        name: 'preview-multi-page-plugin',
        apply: 'serve',
        
        configResolved(config) {
            previewPort = config.preview?.port || 4173;
            // const host = config.preview?.host || 'localhost';
            serverUrl = `http://localhost:${previewPort}`;
        },
        
        configurePreviewServer(server) {
            const projectRoot = process.cwd();
            const pageFilenameMap = new Map(
                pagesToProcess.map((page: any) => [page.filename, page])
            );
            const pageNameMap = new Map(
                pagesToProcess.map((page: any) => [page.name, page])
            );

            server.httpServer?.once('listening', () => {
                console.log('\n【预览服务器已启动！】');
                console.log('【构建产物预览 - 可访问页面】:');
                
                pagesToProcess.forEach((page: any) => {
                    console.log(`   • ${page.title}`);
                    console.log(`     访问地址: ${serverUrl}/${page.filename}`);
                    console.log(`     简化访问: ${serverUrl}/${page.name}`);
                    console.log('');
                });
                
                console.log('【网络访问地址】:');
                console.log(`   Local: ${serverUrl}/`);
                Object.values(os.networkInterfaces()).forEach((interfaces) => {
                    interfaces?.forEach((iface) => {
                        if (iface.family === 'IPv4' && !iface.internal) {
                            console.log(`   Network: http://${iface.address}:${previewPort}/`);
                        }
                    });
                });
                console.log('\n提示：预览基于dist目录产物，修改代码需重新执行build后生效');
            });

            server.middlewares.use((req, res, next) => {
                const url = req.url?.replace(/\/+$/, '') || '';
                if (!url) return next();

                let page: any = null;
                let targetHtmlPath: string = '';

                if (url.endsWith('.html')) {
                    const filename = url.slice(1);
                    page = pageFilenameMap.get(filename);
                }
                else if (!url.includes('.')) {
                    const pageName = url.slice(1) || 'home';
                    page = pageNameMap.get(pageName);
                }

                if (page) {
                    targetHtmlPath = path.resolve(projectRoot, 'dist', page.filename);
                    if (!fs.existsSync(targetHtmlPath)) {
                        console.error(`\n【预览错误】: 页面产物不存在 -> ${targetHtmlPath}`);
                        console.error(`【解决方案】: 请先执行 pnpm run build 构建产物后再预览`);
                        res.statusCode = 404;
                        res.end(`<h1>404 - 页面产物不存在</h1><p>路径：${targetHtmlPath}</p><p>请先执行构建命令</p>`);
                        return;
                    }

                    try {
                        const html = fs.readFileSync(targetHtmlPath, 'utf-8');
                        res.setHeader('Content-Type', 'text/html; charset=utf-8');
                        res.end(html);
                    } 
                    catch (err) {
                        console.error(`\n【预览错误】: 读取页面产物失败 -> ${targetHtmlPath}`);
                        console.error(`【错误信息】: ${(err as Error).message}`);
                        res.statusCode = 500;
                        res.end(`<h1>500 - 读取页面失败</h1><p>请检查dist目录权限或产物完整性</p>`);
                    }
                    return;
                }
                next();
            });
        }
    };
};

export default previewMultiPagePlugin;
