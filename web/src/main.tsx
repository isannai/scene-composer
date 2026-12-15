import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { boot } from './store';

// 브라우저 오른쪽 클릭 메뉴(이미지 저장·주소 복사 등)는 막음. 글 입력 칸에서는 복사·붙여넣기를 위해 남김
document.addEventListener('contextmenu', e => {
  if (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable="true"]')) return;
  e.preventDefault();
});

createRoot(document.getElementById('root')!).render(<App />);
boot();
