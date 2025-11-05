import React from 'react';
import ReactDOM from 'react-dom/client';
import Home from './index.tsx';
import '../../styles/reset.css';
import 'lib-flexible';

ReactDOM.createRoot(document.getElementById('home-root')!)
    .render(
        <Home />
    );
