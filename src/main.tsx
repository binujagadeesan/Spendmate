import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AdminView } from './components/AdminView.tsx';
import './index.css';

const isAdminRoute = window.location.pathname === '/admin' || window.location.pathname.startsWith('/admin/');

createRoot(document.getElementById('root')!).render(isAdminRoute ? <AdminView /> : <App />);
