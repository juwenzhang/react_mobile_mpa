import { defineConfig } from "rspress/config"
import path from "node:path"

export default defineConfig({
    root: path.resolve(__dirname, 'docs'),
    title: 'react_mobile_mpa',
    icon: 'https://rspress.rs/rspress-logo.webp',
    logo: {
        light: 'https://rspress.rs/rspress-logo.webp',
        dark: 'https://rspress.rs/rspress-logo.webp',
    },
    themeConfig: {
        lastUpdated: true,
        footer: {
            message: 'react_mobile_mpa',
        },
        socialLinks: [
            {
                icon: 'github',
                mode: 'link',
                content: 'https://github.com/juwenzhang/react_mobile_mpa',
            }
        ],
        prevPageText: '上一篇(prevPageText) ⬅️',
        nextPageText: '下一篇(nextPageText) ➡️',
    },
    // base: '/react_mobile_mpa/',
})
