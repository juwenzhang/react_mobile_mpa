import { type Plugin, type IndexHtmlTransformResult } from 'vite';
import path from 'node:path';
import PagesConfig, { defaultInjectConfig } from '../../configs/pages';
import fs from 'fs';

const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.less', '.scss', '.sass'];
const FORCE_INJECT_CSS = ['normalize.css'];

interface GlobalInjectPluginOptions {
    isProd?: boolean;
    targetPages?: string[];
}

export default function globalInjectPlugin(options: GlobalInjectPluginOptions = {}): Plugin {
    const { targetPages, isProd = false } = options;
    const pagesToProcess = targetPages
        ? PagesConfig.filter(page => targetPages.includes(page.name))
        : PagesConfig;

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

    let builtAssets: Map<string, string> = new Map();

    return {
        name: 'vite-plugin-global-inject',
        apply(config, { command }) {
            return command === 'build' || command === 'serve';
        },
        enforce: 'pre',

        transformIndexHtml(html: string, ctx): IndexHtmlTransformResult | void {
            const { filename, server, bundle } = ctx;
            
            const page = pagesToProcess.find(p => 
                filename?.endsWith(p.filename) || filename?.includes(p.filename)
            );
            
            if (!page) {
                return;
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

            const isDev = !!server;
            const tags = [];

            for (const cssPath of finalInjectCss) {
                let href = cssPath;
                
                if (isDev) {
                    if (isExternalResource(cssPath)) {
                        href = cssPath;
                    } else if (isNodeModuleResource(cssPath)) {
                        href = `/${cssPath}`;
                    } else if (isSourceFile(cssPath)) {
                        href = `/${cssPath}`;
                    } else {
                        href = `/${cssPath}`;
                    }
                } else {
                    if (isExternalResource(cssPath)) {
                        href = cssPath;
                    } else if (isNodeModuleResource(cssPath)) {
                        href = `/${cssPath}`;
                    } else if (isSourceFile(cssPath)) {
                        const entryName = getSourceEntryName(cssPath);
                        const builtAsset = bundle && Object.entries(bundle).find(([key, asset]: [string, any]) => 
                            asset.type === 'asset' && 
                            asset.fileName.includes(entryName) && 
                            asset.fileName.endsWith('.css')
                        );
                        if (builtAsset) {
                            href = `/${builtAsset[1].fileName}`;
                        } else {
                            console.warn(`【全局注入警告】未找到编译后的 CSS 文件: ${cssPath}`);
                            href = `/${cssPath}`;
                        }
                    } else {
                        href = `/${cssPath}`;
                    }
                }

                tags.push({
                    tag: 'link',
                    attrs: {
                        rel: 'stylesheet',
                        href: href,
                        'data-global-inject': 'true',
                        'data-resource-type': isExternalResource(cssPath) ? 'external' : 
                                            isNodeModuleResource(cssPath) ? 'node-module' : 
                                            isSourceFile(cssPath) ? 'source' : 'static'
                    },
                    injectTo: 'head' as const,
                });
            }
            for (const jsPath of finalInjectJs) {
                let src = jsPath;
                const isSource = isSourceFile(jsPath);
                
                if (isDev) {
                    if (isExternalResource(jsPath)) {
                        src = jsPath;
                    } else if (isNodeModuleResource(jsPath)) {
                        src = `/${jsPath}`;
                    } else if (isSource) {
                        src = `/${jsPath}`;
                    } else {
                        src = `/${jsPath}`;
                    }
                } else {
                    if (isExternalResource(jsPath)) {
                        src = jsPath;
                    } else if (isNodeModuleResource(jsPath)) {
                        src = `/${jsPath}`;
                    } else if (isSource) {
                        const entryName = getSourceEntryName(jsPath);
                        const builtChunk = bundle && Object.entries(bundle).find(([key, chunk]: [string, any]) => 
                            chunk.type === 'chunk' && 
                            (chunk.facadeModuleId?.includes(entryName) || chunk.name?.includes(entryName))
                        );
                        if (builtChunk) {
                            src = `/${builtChunk[1].fileName}`;
                        } else {
                            console.warn(`【全局注入警告】未找到编译后的 JS 文件: ${jsPath}`);
                            src = `/${jsPath}`;
                        }
                    } else {
                        src = `/${jsPath}`;
                    }
                }
                let scriptType = 'text/javascript';
                if (isSource) {
                    scriptType = 'module';
                }
                else if (isExternalResource(jsPath)) {
                    scriptType = 'text/javascript';
                }

                tags.push({
                    tag: 'script',
                    attrs: {
                        src: src,
                        type: scriptType,
                        'data-global-inject': 'true',
                        'data-resource-type': isExternalResource(jsPath) ? 'external' : 
                                            isNodeModuleResource(jsPath) ? 'node-module' : 
                                            isSource ? 'source' : 'static'
                    },
                    injectTo: 'head' as const,
                });
            }
            if (tags.length > 0) {
                console.log(`【全局注入】页面 ${page.name} 注入 ${tags.length} 个资源`);
                tags.forEach(tag => {
                    const resourceType = tag.attrs?.['data-resource-type'];
                    const href = tag.attrs?.href || tag.attrs?.src;
                    console.log(`  - ${resourceType}: ${href}`);
                });
            }

            return { html, tags };
        },

        config(config, { command }) {
            if (command === 'build') {
                const allInjectPaths = pagesToProcess.flatMap((page: any) => {
                    const { inject = {} } = page;
                    const { js = [], css = [], disableDefaultAdapt = false } = inject;
                    return [
                        ...(disableDefaultAdapt ? js : [...defaultInjectConfig.js, ...js]),
                        ...(disableDefaultAdapt ? css : [...defaultInjectConfig.css, ...css]),
                        ...FORCE_INJECT_CSS,
                    ];
                });
                const sourceEntries = allInjectPaths
                    .filter((path: string) => 
                        isSourceFile(path) && 
                        !isExternalResource(path) &&
                        !isNodeModuleResource(path) &&
                        fs.existsSync(path)
                    )
                    .reduce((acc: Record<string, string>, filePath: string) => {
                        const entryName = getSourceEntryName(filePath);
                        acc[entryName] = path.resolve(process.cwd(), filePath);
                        return acc;
                    }, {});
                const existingInput = config.build?.rollupOptions?.input;
                const mergedInput = {
                    ...(typeof existingInput === 'object' ? existingInput : {}),
                    ...sourceEntries,
                };

                return {
                    build: {
                        rollupOptions: {
                            ...config.build?.rollupOptions,
                            input: mergedInput,
                        },
                    },
                };
            }
            return config;
        },
        generateBundle(options, bundle) {
            builtAssets = new Map();
            Object.entries(bundle).forEach(([key, asset]) => {
                if (asset.type === 'chunk' || asset.type === 'asset') {
                    builtAssets.set(asset.name || key, asset.fileName);
                }
            });
            console.log('【全局注入构建信息】');
            console.log(`  - 总资源数量: ${builtAssets.size}`);
            builtAssets.forEach((fileName, name) => {
                console.log(`  - ${name} -> ${fileName}`);
            });
        },

        configureServer(server) {
            const allInjectPaths = pagesToProcess.flatMap((page: any) => {
                const { inject = {} } = page;
                const { js = [], css = [], disableDefaultAdapt = false } = inject;
                return [
                    ...(disableDefaultAdapt ? js : [...defaultInjectConfig.js, ...js]),
                    ...(disableDefaultAdapt ? css : [...defaultInjectConfig.css, ...css]),
                ];
            });
            allInjectPaths
                .filter((path: string) => 
                    isSourceFile(path) && 
                    !isExternalResource(path) &&
                    !isNodeModuleResource(path) &&
                    fs.existsSync(path)
                )
                .forEach(filePath => {
                    const absolutePath = path.resolve(server.config.root, filePath);
                    server.watcher.add(absolutePath);
                    console.log(`【全局注入】监听文件变化: ${filePath}`);
                });

            console.log(`【全局注入】开发环境已配置，监听 ${pagesToProcess.length} 个页面的注入资源`);
        },
    };
}