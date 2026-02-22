import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import DOMPurify from 'dompurify';

interface InjectedElement {
  id: string;
  type: string;
  htmlCode?: string;
  cssCode?: string;
  pageRoute?: string;
  content: string;
  styles: Record<string, string>;
}

function scopeCss(css: string, scopeClass: string): string {
  let result = '';
  let depth = 0;
  let inAtRule = false;
  
  const lines = css.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) { result += '\n'; continue; }
    
    const openBraces = (trimmed.match(/\{/g) || []).length;
    const closeBraces = (trimmed.match(/\}/g) || []).length;
    
    if (trimmed.startsWith('@') && !trimmed.startsWith('@keyframes')) {
      inAtRule = true;
      result += line + '\n';
      depth += openBraces - closeBraces;
      continue;
    }
    
    if (trimmed.startsWith('@keyframes')) {
      result += line + '\n';
      depth += openBraces - closeBraces;
      continue;
    }
    
    if (depth > 0 && inAtRule) {
      if (trimmed.includes('{') && !trimmed.startsWith('from') && !trimmed.startsWith('to') && !/^\d+%/.test(trimmed)) {
        const selectorEnd = trimmed.indexOf('{');
        const selector = trimmed.slice(0, selectorEnd).trim();
        const rest = trimmed.slice(selectorEnd);
        result += `  .${scopeClass} ${selector} ${rest}\n`;
      } else {
        result += line + '\n';
      }
      depth += openBraces - closeBraces;
      if (depth <= 0) { inAtRule = false; depth = 0; }
      continue;
    }
    
    if (trimmed.includes('{') && !trimmed.startsWith('from') && !trimmed.startsWith('to') && !/^\d+%/.test(trimmed)) {
      const selectorEnd = trimmed.indexOf('{');
      const selector = trimmed.slice(0, selectorEnd).trim();
      const rest = trimmed.slice(selectorEnd);
      result += `.${scopeClass} ${selector} ${rest}\n`;
    } else {
      result += line + '\n';
    }
    depth += openBraces - closeBraces;
    if (depth < 0) depth = 0;
  }
  return result;
}

export default function CustomPage({ slug }: { slug: string }) {
  const styleRef = useRef<HTMLStyleElement | null>(null);

  const { data: customizations, isLoading } = useQuery<Record<string, Record<string, any>>>({
    queryKey: ['/api/customizations/active'],
    staleTime: 60000,
  });

  const pageElement = customizations?.live_editor?.['__injected_elements__']
    ? (customizations.live_editor['__injected_elements__'] as InjectedElement[]).find(
        (el) => el.type === 'page' && el.pageRoute === slug
      )
    : null;

  const scopeClass = pageElement ? `page-scope-${pageElement.id.replace(/[^a-zA-Z0-9_-]/g, '')}` : '';

  useEffect(() => {
    if (pageElement?.cssCode && scopeClass) {
      const scoped = scopeCss(pageElement.cssCode, scopeClass);
      if (!styleRef.current) {
        const style = document.createElement('style');
        style.setAttribute('data-custom-page', slug);
        document.head.appendChild(style);
        styleRef.current = style;
      }
      styleRef.current.textContent = scoped;
    }
    return () => {
      if (styleRef.current) {
        styleRef.current.remove();
        styleRef.current = null;
      }
    };
  }, [pageElement?.cssCode, scopeClass, slug]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-amber-500 text-lg">جاري التحميل...</div>
      </div>
    );
  }

  if (!pageElement) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center" dir="rtl">
        <div className="text-center space-y-4">
          <div className="text-6xl text-amber-500">404</div>
          <h1 className="text-2xl font-bold text-white font-cairo">الصفحة غير موجودة</h1>
          <p className="text-gray-400">الصفحة المطلوبة "{slug}" غير موجودة</p>
          <a href="/" className="inline-block bg-amber-600 text-black px-6 py-2 rounded-lg font-bold hover:bg-amber-500 transition">
            العودة للرئيسية
          </a>
        </div>
      </div>
    );
  }

  const sanitizedHtml = DOMPurify.sanitize(pageElement.htmlCode || pageElement.content || '', {
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed'],
    ADD_ATTR: ['class', 'id', 'style', 'href', 'target', 'src', 'alt', 'placeholder', 'type', 'value', 'dir'],
    ALLOW_DATA_ATTR: true,
  });

  const containerStyles: Record<string, string> = {
    direction: 'rtl',
    fontFamily: 'Cairo, sans-serif',
    width: '100%',
    minHeight: '100vh',
    ...Object.fromEntries(
      Object.entries(pageElement.styles || {}).map(([k, v]) => [
        k.replace(/-([a-z])/g, (_: string, c: string) => c.toUpperCase()),
        v,
      ])
    ),
  };

  return (
    <div className="min-h-screen bg-gray-950">
      <div
        className={scopeClass}
        style={containerStyles}
        dangerouslySetInnerHTML={{ __html: sanitizedHtml }}
      />
    </div>
  );
}
