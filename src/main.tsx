import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './app/styles.css';
import './features/ensemble/ui/ensemble.css';
const root = document.getElementById('root');
if (!root) throw new Error('页面挂载点缺失');
createRoot(root).render(<App />);
