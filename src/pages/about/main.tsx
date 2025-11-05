import React from 'react';
import ReactDOM from 'react-dom/client';
import About from './index.tsx';
import '../../styles/reset.css';
import 'lib-flexible';

ReactDOM.createRoot(document.getElementById('about-root')!)
    .render(
        <About />
    );
