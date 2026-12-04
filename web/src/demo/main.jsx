import { createRoot } from 'react-dom/client';
import '../styles/base.css';
import './demo.css';
import './integration.css';
import { App } from './App.jsx';

createRoot(document.getElementById('root')).render(<App />);
