import {createRoot} from 'react-dom/client';
import MobileApp from '../../src/MobileApp.jsx';
import '../../src/studio/studio.css';
createRoot(document.getElementById('root')).render(<MobileApp benchHref="../demo/#bench" onSignOut={()=>location.assign('../demo/#home')}/>);