import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import process from 'node:process';
import { devMultiPagePlugin, htmlMultiPagePlugin, previewMultiPagePlugin } from './plugins';
import { buildGlobalInjectPlugin } from './plugins/prod/htmlMultiPagePlugin';
import PagesConfig from './configs/pages';

const getTargetPage = () => {
    const args = process.argv.slice(2);
    const pageArg = args.find(arg => arg.startsWith('--page='));
    if (pageArg) {
        const pageName = pageArg.split('=')[1];
        return PagesConfig.some(p => p.name === pageName) ? pageName : null;
    }
    const pageIndex = args.findIndex(arg => arg === '--page');
    if (pageIndex !== -1 && args[pageIndex + 1]) {
        const pageName = args[pageIndex + 1];
        return PagesConfig.some(p => p.name === pageName) ? pageName : null;
    }
    return null;
};

export default defineConfig(({ command, mode }) => {
    const isProd = command === 'build';
    const isPreview = command === 'serve' && mode === 'production';
    const targetPageName = getTargetPage() as string;

    const pagesToProcess = targetPageName
        ? PagesConfig.filter(page => page.name === targetPageName)
        : PagesConfig;
    const targetPageNames = pagesToProcess.map(page => page.name);

    if (targetPageName && pagesToProcess.length === 0) {
        console.warn(`[未找到页面 "${targetPageName}"]，将启动所有页面`);
    }

    return {
        plugins: [
            !isProd && !isPreview && devMultiPagePlugin(pagesToProcess, !!targetPageName),
            react(),
            isProd && buildGlobalInjectPlugin(), // 新增：构建时处理全局注入资源
            isProd && htmlMultiPagePlugin(isProd, pagesToProcess),
            isPreview && previewMultiPagePlugin(pagesToProcess),
            // https://github.com/vbenjs/vite-plugin-html 这个插件有坑
            // createHtmlPlugin({
            //     minify: isProd,
            //     pages: pagesToProcess.map(page => {
            //         const entryScript = isProd 
            //             ? `<script src="/static/js/${page.name}-[hash].js" type="module"></script>` 
            //             : `<script src="/${page.entry.startsWith('/') ? page.entry.slice(1) : page.entry}" type="module"></script>`;
            //         return {
            //             entry: path.resolve(__dirname, page.entry.startsWith('/') ? page.entry.slice(1) : page.entry),
            //             template: path.resolve(__dirname, pageTemplateDir, page.template),
            //             filename: page.filename,
            //             injectOptions: {
            //                 data: {
            //                     title: page.title,
            //                     pageName: page.name,
            //                     injectScript: entryScript
            //                 },
            //                 tags: (page.meta || []).map(meta => ({
            //                     injectTo: 'head-prepend' as const,
            //                     tag: 'meta',
            //                     attrs: {
            //                         name: meta.name,
            //                         content: meta.content
            //                     }
            //                 }))
            //             }
            //         };
            //     })
            // })
        ].filter(Boolean),
        server: {
            port: 3001,
            host: true,
            watch: {
                include: ['configs/templates/**/*.html', 'src/**/*'],
                ignored: ['node_modules/**/*', 'dist/**/*']
            }
        },
        publicDir: 'public',
        assetsInclude: ['**/*.jpg', '**/*.png', '**/*.gif', '**/*.svg', '**/*.ico', '**/*.woff2', '**/*.woff', '**/*.ttf', '**/*.eot'],
        optimizeDeps: {
            exclude: ['configs/templates']
        },
        build: {
            outDir: 'dist',
            emptyOutDir: true,
            copyPublicDir: true,
            rollupOptions: {
                input: Object.fromEntries(
                    pagesToProcess.map(page => [
                        page.name,
                        path.resolve(__dirname, page.entry.startsWith('/') ? page.entry.slice(1) : page.entry)
                    ])
                ),
                output: {
                    dir: 'dist',
                    chunkFileNames: (chunkInfo) => {
                        if (chunkInfo.name.includes('global-inject')) {
                            return 'shared/js/[name]-[hash].js';
                        }
                        return 'static/js/[name]-[hash].js';
                    },
                    entryFileNames: (chunkInfo) => {
                        if (chunkInfo.name.includes('global-inject')) {
                            return 'shared/js/[name]-[hash].js';
                        }
                        return 'static/js/[name]-[hash].js';
                    },
                    assetFileNames: (assetInfo) => {
                        const extType = assetInfo.name?.split('.')[1];
                        if (extType === 'css') {
                            if (assetInfo.name?.includes('global-inject') || assetInfo.name?.includes('shared') || assetInfo.name?.includes('adaptor')) {
                                return 'shared/css/[name]-[hash][extname]';
                            }
                            return 'static/css/[name]-[hash][extname]';
                        }
                        if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'ico'].includes(extType as string)) {
                            return 'shared/images/[name]-[hash][extname]';
                        }
                        if (['woff', 'woff2', 'ttf', 'eot'].includes(extType as string)) {
                            return 'shared/fonts/[name]-[hash][extname]';
                        }
                        return 'static/[ext]/[name]-[hash][extname]';
                    }
                }
            }
        },
        resolve: {
            alias: {
                '@': path.resolve(__dirname, 'src'),
                '@base': path.resolve(__dirname, 'src/base'),
                'BASE': path.resolve(__dirname, 'src/base'),
                '@components': path.resolve(__dirname, 'src/components'),
                'COMPONENTS': path.resolve(__dirname, 'src/components')
            }
        },
    };
});