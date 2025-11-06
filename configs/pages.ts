/**
 * https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta
 * meta 信息的指定，提前看看这个文档吧，呃呃呃，对于使用该MPA架构的注意一下吧，这个文档提前看一看
 */
/**
 * 注意 templates 下的 .gitkeep 文件，不要随意删除，是一种处理 vite 随意清理 templates 目录的一个临时方案吧
 * 后续有更好的方案在来解决啊，【待解决，但是不是高优任务】
 */
/**
 * template 和 filename 区分吧
 * template 是指模板文件，filename 是指生成的文件名称
 * template 可以多个pages 进行复用的，但是 filename只能够是唯一的，否则可能会打包出现问题吧
 */

export interface PageConfig {
    name: string;
    entry: string;
    entryProd?: string;
    template: string;
    filename: string;
    title: string;
    meta?: Array<{ name: string; content: string }>;
    inject?: {
        js: string[];
        css: string[];
        disableDefaultDadaptor?: boolean;
    }
}

const defaultInjectConfig = {
    js: ['src/shared/adaptor/js/mobile_adaptor.ts'],
    css: ['src/shared/adaptor/css/mobile_adaptor.scss']
}

const PagesConfig: PageConfig[] = [
    {
        name: 'home',
        entry: '/src/pages/home/main.tsx',
        entryProd: 'static/js/home-[hash].js',
        template: 'index.html',
        filename: 'home.html',
        title: '首页 - MPA 应用',
        meta: [
            { 
                name: 'keywords',
                content: '这是首页的描述',
            },
            { 
                name: 'description',
                content: '这是首页的描述',
            },
        ],
    },
    {
        name: 'about',
        entry: '/src/pages/about/main.tsx',
        entryProd: 'static/js/about-[hash].js',
        template: 'index.html',
        filename: 'about.html',
        title: '个人中心 - MPA 应用',
        meta: [
            { 
                name: 'keywords',
                content: '这是个人中心的描述',
            },
            { 
                name: 'description',
                content: '这是个人中心的描述',
            },
        ],
    },
]

export default PagesConfig;
export {
    defaultInjectConfig,
}
