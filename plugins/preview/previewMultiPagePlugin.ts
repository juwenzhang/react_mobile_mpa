import { type Plugin } from 'vite';
import path from 'node:path';
import fs from 'fs';

const previewMultiPagePlugin = (pagesToProcess: any): Plugin => {
    let serverUrl: string = '';
    
    return {
        name: 'preview-multi-page-plugin',
        apply: 'serve',
        
        configResolved(config) {
            const port = config.preview?.port || 4173;
            serverUrl = `http://localhost:${port}`;
        },
        
        configurePreviewServer(server) {
            server.httpServer?.once('listening', () => {
                console.log('\n【预览服务器已启动！】');
                console.log('【可访问页面】:');
                
                pagesToProcess.forEach((page: any) => {
                    console.log(`   • ${page.title}: ${serverUrl}/${page.filename}`);
                });
                
                console.log('');
            });
            server.middlewares.use((req, res, next) => {
                const url = req.url;
                if (!url) return next();
                const page = pagesToProcess.find((p: any) => url === `/${p.filename}`);
                if (page) {
                    const templatePath = path.resolve(process.cwd(), 'dist', page.filename);
                    
                    if (!fs.existsSync(templatePath)) {
                        console.error(`【预览文件不存在】: ${templatePath}`);
                        return next();
                    }
                    
                    const html = fs.readFileSync(templatePath, 'utf-8');
                    res.setHeader('Content-Type', 'text/html');
                    res.end(html);
                    return;
                }
                
                next();
            });
        }
    };
};

export default previewMultiPagePlugin;
