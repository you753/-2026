import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/queryClient';
import DOMPurify from 'dompurify';
import {
  Paintbrush, X, Type, Palette, Move, Plus, Save, Eye, EyeOff,
  MousePointer2, RotateCcw, Trash2, Square, GripVertical,
  AlignLeft, AlignCenter, AlignRight, Bold, Italic, Underline,
  ChevronUp, ChevronDown, Settings, Layers, Maximize2, Minimize2,
  RectangleHorizontal, FormInput, Link2, SeparatorHorizontal, Heading,
  FileText, MousePointerClick, TextCursorInput, LayoutGrid, Image,
  Code, FileCode
} from 'lucide-react';

interface EditableElement {
  element: HTMLElement;
  rect: DOMRect;
  tagName: string;
  text: string;
  computedStyles: {
    color: string;
    backgroundColor: string;
    fontSize: string;
    fontWeight: string;
    fontStyle: string;
    textAlign: string;
    borderRadius: string;
    padding: string;
    margin: string;
    textDecoration: string;
    display: string;
  };
  path: string;
  id: string;
}

interface CustomOverride {
  selector: string;
  styles: Record<string, string>;
  textContent?: string;
  visible?: boolean;
  customButtons?: Array<{ label: string; action: string; style: Record<string, string> }>;
  context?: 'main' | 'iframe';
}

interface InjectedElement {
  id: string;
  type: 'button' | 'text' | 'heading' | 'input' | 'link' | 'divider' | 'section' | 'card' | 'badge' | 'html' | 'page';
  parentSelector: string;
  parentContext: 'main' | 'iframe';
  content: string;
  htmlCode?: string;
  cssCode?: string;
  pageRoute?: string;
  styles: Record<string, string>;
  attributes?: Record<string, string>;
  position: 'prepend' | 'append' | 'before' | 'after';
}

type ElementTypeOption = {
  type: InjectedElement['type'];
  label: string;
  icon: any;
  defaultContent: string;
  defaultStyles: Record<string, string>;
};

function rgbToHex(rgb: string): string {
  if (rgb.startsWith('#')) return rgb;
  const match = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return '#000000';
  const r = parseInt(match[1]).toString(16).padStart(2, '0');
  const g = parseInt(match[2]).toString(16).padStart(2, '0');
  const b = parseInt(match[3]).toString(16).padStart(2, '0');
  return `#${r}${g}${b}`;
}

function escapeCssSelector(cls: string): string {
  return cls.replace(/([^\w-])/g, '\\$1');
}

function isSafeClassName(c: string): boolean {
  if (!c) return false;
  const unsafePrefixes = ['hover:', 'dark:', 'focus:', 'active:', 'group-hover:', 'group-focus:', 'sm:', 'md:', 'lg:', 'xl:', '2xl:', 'peer-', 'data-', 'aria-', 'first:', 'last:', 'odd:', 'even:', 'disabled:', 'checked:', 'placeholder:', 'before:', 'after:', 'motion-'];
  for (const prefix of unsafePrefixes) {
    if (c.startsWith(prefix)) return false;
  }
  if (c.includes('[') || c.includes(']') || c.includes('/') || c.includes('!')) return false;
  return true;
}

function getElementPath(el: HTMLElement, rootBody?: HTMLElement): string {
  const stopAt = rootBody || document.body;
  const parts: string[] = [];
  let current: HTMLElement | null = el;
  while (current && current !== stopAt) {
    let selector = current.tagName.toLowerCase();
    if (current.id && !current.id.includes(':')) {
      selector += `#${escapeCssSelector(current.id)}`;
    } else if (current.className && typeof current.className === 'string') {
      const safeClasses = current.className.split(' ').filter(isSafeClassName).slice(0, 2);
      if (safeClasses.length > 0) {
        selector += safeClasses.map(c => `.${escapeCssSelector(c)}`).join('');
      }
    }
    if (current.parentElement) {
      const siblings = Array.from(current.parentElement.children).filter(c => c.tagName === current!.tagName);
      if (siblings.length > 1) {
        const idx = siblings.indexOf(current);
        selector += `:nth-child(${idx + 1})`;
      }
    }
    parts.unshift(selector);
    current = current.parentElement;
  }
  return parts.join(' > ');
}

function getIframeDocument(): Document | null {
  try {
    const iframe = document.querySelector('iframe[title="النظام"]') as HTMLIFrameElement;
    if (iframe && iframe.contentDocument) {
      return iframe.contentDocument;
    }
  } catch {}
  return null;
}

function isElementInIframe(el: HTMLElement): boolean {
  try {
    return el.ownerDocument !== document;
  } catch {
    return false;
  }
}

const ELEMENT_TYPES: ElementTypeOption[] = [
  {
    type: 'button',
    label: 'زر',
    icon: MousePointerClick,
    defaultContent: 'زر جديد',
    defaultStyles: { 'background-color': '#d97706', 'color': '#000', 'padding': '8px 20px', 'border-radius': '8px', 'border': 'none', 'font-weight': 'bold', 'cursor': 'pointer', 'font-size': '14px', 'font-family': 'Cairo, sans-serif' },
  },
  {
    type: 'text',
    label: 'نص',
    icon: Type,
    defaultContent: 'نص جديد',
    defaultStyles: { 'color': '#333', 'font-size': '14px', 'padding': '4px 0', 'font-family': 'Cairo, sans-serif' },
  },
  {
    type: 'heading',
    label: 'عنوان',
    icon: Heading,
    defaultContent: 'عنوان جديد',
    defaultStyles: { 'color': '#111', 'font-size': '22px', 'font-weight': 'bold', 'padding': '8px 0', 'font-family': 'Cairo, sans-serif' },
  },
  {
    type: 'input',
    label: 'حقل إدخال',
    icon: TextCursorInput,
    defaultContent: '',
    defaultStyles: { 'padding': '8px 12px', 'border': '1px solid #d1d5db', 'border-radius': '8px', 'font-size': '14px', 'width': '100%', 'font-family': 'Cairo, sans-serif', 'direction': 'rtl' },
  },
  {
    type: 'link',
    label: 'رابط',
    icon: Link2,
    defaultContent: 'رابط جديد',
    defaultStyles: { 'color': '#d97706', 'text-decoration': 'underline', 'cursor': 'pointer', 'font-size': '14px', 'font-family': 'Cairo, sans-serif' },
  },
  {
    type: 'divider',
    label: 'فاصل',
    icon: SeparatorHorizontal,
    defaultContent: '',
    defaultStyles: { 'border-top': '1px solid #e5e7eb', 'margin': '12px 0', 'width': '100%' },
  },
  {
    type: 'section',
    label: 'قسم',
    icon: LayoutGrid,
    defaultContent: 'قسم جديد',
    defaultStyles: { 'padding': '20px', 'border': '2px dashed #d97706', 'border-radius': '12px', 'background-color': 'rgba(217, 119, 6, 0.05)', 'margin': '12px 0', 'min-height': '60px', 'text-align': 'center', 'color': '#d97706', 'font-family': 'Cairo, sans-serif', 'font-size': '14px' },
  },
  {
    type: 'card',
    label: 'بطاقة',
    icon: RectangleHorizontal,
    defaultContent: 'محتوى البطاقة',
    defaultStyles: { 'padding': '16px', 'border-radius': '12px', 'background-color': '#fff', 'box-shadow': '0 1px 3px rgba(0,0,0,0.12)', 'margin': '8px 0' },
  },
  {
    type: 'badge',
    label: 'شارة',
    icon: FileText,
    defaultContent: 'جديد',
    defaultStyles: { 'background-color': '#d97706', 'color': '#000', 'padding': '2px 10px', 'border-radius': '20px', 'font-size': '12px', 'font-weight': 'bold', 'display': 'inline-block', 'font-family': 'Cairo, sans-serif' },
  },
  {
    type: 'html',
    label: 'كود HTML',
    icon: Code,
    defaultContent: '',
    defaultStyles: { 'direction': 'rtl', 'font-family': 'Cairo, sans-serif' },
  },
  {
    type: 'page',
    label: 'صفحة كاملة',
    icon: FileCode,
    defaultContent: '',
    defaultStyles: { 'direction': 'rtl', 'font-family': 'Cairo, sans-serif', 'width': '100%' },
  },
];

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

function createDomElement(item: InjectedElement, doc: Document): HTMLElement | null {
  let el: HTMLElement;
  switch (item.type) {
    case 'button':
      el = doc.createElement('button');
      el.textContent = item.content;
      break;
    case 'text':
      el = doc.createElement('p');
      el.textContent = item.content;
      break;
    case 'heading':
      el = doc.createElement('h3');
      el.textContent = item.content;
      break;
    case 'input':
      el = doc.createElement('input');
      (el as HTMLInputElement).placeholder = item.content || 'أدخل النص هنا...';
      if (item.attributes?.type) (el as HTMLInputElement).type = item.attributes.type;
      break;
    case 'link':
      el = doc.createElement('a');
      el.textContent = item.content;
      (el as HTMLAnchorElement).href = item.attributes?.href || '#';
      break;
    case 'divider':
      el = doc.createElement('hr');
      break;
    case 'section':
      el = doc.createElement('div');
      el.textContent = item.content || 'قسم جديد';
      break;
    case 'card':
      el = doc.createElement('div');
      el.textContent = item.content;
      break;
    case 'badge':
      el = doc.createElement('span');
      el.textContent = item.content;
      break;
    case 'html':
    case 'page': {
      const scopeClass = `injected-scope-${item.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
      el = doc.createElement('div');
      el.className = scopeClass;
      if (item.cssCode) {
        const scopedCss = scopeCss(item.cssCode, scopeClass);
        const existingStyle = doc.querySelector(`[data-injected-style="${item.id}"]`);
        if (existingStyle) existingStyle.remove();
        const styleTag = doc.createElement('style');
        styleTag.setAttribute('data-injected-style', item.id);
        styleTag.textContent = scopedCss;
        (doc.head || doc.documentElement).appendChild(styleTag);
      }
      if (item.htmlCode) {
        const sanitized = DOMPurify.sanitize(item.htmlCode, {
          FORBID_TAGS: ['script', 'iframe', 'object', 'embed'],
          ADD_ATTR: ['class', 'id', 'style', 'href', 'target', 'src', 'alt', 'placeholder', 'type', 'value', 'dir', 'data-page-link'],
          ALLOW_DATA_ATTR: true,
        });
        el.innerHTML = sanitized;
      } else if (item.content) {
        el.textContent = item.content;
      }
      if (item.type === 'page' && item.pageRoute) {
        el.setAttribute('data-page-route', item.pageRoute);
      }
      break;
    }
    default:
      el = doc.createElement('div');
      el.textContent = item.content;
  }
  el.setAttribute('data-injected-id', item.id);
  el.setAttribute('data-injected', 'true');
  Object.entries(item.styles).forEach(([k, v]) => {
    el.style.setProperty(k, v);
  });
  if (item.attributes) {
    Object.entries(item.attributes).forEach(([k, v]) => {
      if (k !== 'type' && k !== 'href' && !k.startsWith('_')) el.setAttribute(k, v);
    });
  }
  return el;
}

function injectElement(item: InjectedElement, doc: Document): boolean {
  const existing = doc.querySelector(`[data-injected-id="${item.id}"]`);
  if (existing) return true;

  let parent: Element | null = null;
  try {
    parent = doc.querySelector(item.parentSelector);
  } catch {}
  if (!parent && item.attributes?._fallbackSelector) {
    try {
      parent = doc.querySelector(item.attributes._fallbackSelector);
    } catch {}
  }
  if (!parent) return false;

  const el = createDomElement(item, doc);
  if (!el) return false;

  switch (item.position) {
    case 'prepend':
      parent.prepend(el);
      break;
    case 'append':
      parent.appendChild(el);
      break;
    case 'before':
      if (parent.parentElement) {
        parent.parentElement.insertBefore(el, parent);
      } else {
        parent.prepend(el);
      }
      break;
    case 'after':
      if (parent.parentElement) {
        parent.parentElement.insertBefore(el, parent.nextSibling);
      } else {
        parent.appendChild(el);
      }
      break;
    default:
      parent.appendChild(el);
  }
  return true;
}

export default function LiveEditor() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [editMode, setEditMode] = useState(false);
  const [selectedElement, setSelectedElement] = useState<EditableElement | null>(null);
  const [highlightedElement, setHighlightedElement] = useState<HTMLElement | null>(null);
  const [panelPosition, setPanelPosition] = useState<{ top: number; left: number }>({ top: 100, left: 20 });
  const [panelMinimized, setPanelMinimized] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, CustomOverride>>({});
  const [hasChanges, setHasChanges] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const panelRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [showAddPanel, setShowAddPanel] = useState(false);
  const [showCodeInjection, setShowCodeInjection] = useState(false);
  const [codeInjection, setCodeInjection] = useState({ htmlCode: '', cssCode: '' });
  const [injectedElements, setInjectedElements] = useState<InjectedElement[]>([]);
  const injectedRef = useRef<InjectedElement[]>([]);
  const defaultAddConfig = {
    type: null as InjectedElement['type'] | null,
    content: '',
    position: 'append' as InjectedElement['position'],
    linkUrl: '#',
    inputType: 'text',
    placeholder: '',
    bgColor: '',
    textColor: '',
    fontSize: '',
    borderStyle: '',
    borderColor: '',
    borderRadius: '',
    padding: '',
    width: '',
    textAlign: 'right',
    htmlCode: '',
    cssCode: '',
    pageRoute: '',
    codeMode: false,
  };
  const [addConfig, setAddConfig] = useState(defaultAddConfig);

  const [editValues, setEditValues] = useState({
    color: '#000000',
    backgroundColor: '#ffffff',
    fontSize: '14',
    fontWeight: 'normal',
    textContent: '',
    textAlign: 'right',
    borderRadius: '8',
    visible: true,
    fontStyle: 'normal',
    textDecoration: 'none',
  });

  const { data: savedOverrides } = useQuery<Record<string, Record<string, any>>>({
    queryKey: ['/api/customizations/active'],
    staleTime: 60000,
  });

  const overridesRef = useRef<Record<string, CustomOverride>>({});
  const isApplyingRef = useRef(false);

  const applyOverrides = useCallback((ov: Record<string, CustomOverride>) => {
    const buildCssForContext = (ctx: 'main' | 'iframe') => {
      let css = '';
      for (const [, override] of Object.entries(ov)) {
        const overrideCtx = override.context || 'main';
        if (overrideCtx !== ctx) continue;
        if (override.styles && Object.keys(override.styles).length > 0) {
          const styleStr = Object.entries(override.styles)
            .map(([prop, val]) => `${prop}: ${val} !important`)
            .join('; ');
          css += `${override.selector} { ${styleStr}; }\n`;
        }
        if (override.visible === false) {
          css += `${override.selector} { display: none !important; }\n`;
        }
      }
      return css;
    };

    const applyToDocument = (doc: Document, ctx: 'main' | 'iframe') => {
      let styleEl = doc.getElementById('live-editor-styles');
      if (!styleEl) {
        styleEl = doc.createElement('style');
        styleEl.id = 'live-editor-styles';
        doc.head.appendChild(styleEl);
      }
      styleEl.textContent = buildCssForContext(ctx);

      for (const [, override] of Object.entries(ov)) {
        const overrideCtx = override.context || 'main';
        if (overrideCtx !== ctx) continue;
        if (override.textContent !== undefined) {
          try {
            const el = doc.querySelector(override.selector);
            if (el && el.childElementCount === 0) {
              el.textContent = override.textContent;
            }
          } catch {}
        }
      }
    };

    applyToDocument(document, 'main');

    try {
      const iframeDoc = getIframeDocument();
      if (iframeDoc) {
        applyToDocument(iframeDoc, 'iframe');
      }
    } catch {}
  }, []);

  const saveMutation = useMutation({
    mutationFn: async (data: Record<string, CustomOverride>) => {
      const promises = Object.entries(data).map(([key, value]) =>
        apiRequest('POST', '/api/admin/customizations', {
          category: 'live_editor',
          key,
          value,
        })
      );
      return Promise.all(promises);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/customizations/active'] });
      queryClient.invalidateQueries({ queryKey: ['/api/admin/customizations'] });
      setHasChanges(false);
    }
  });

  const saveInjectedMutation = useMutation({
    mutationFn: async (items: InjectedElement[]) => {
      return apiRequest('POST', '/api/admin/customizations', {
        category: 'live_editor',
        key: '__injected_elements__',
        value: items,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/customizations/active'] });
    }
  });

  const applyInjectedElements = useCallback((items: InjectedElement[]) => {
    for (const item of items) {
      const doc = item.parentContext === 'iframe' ? getIframeDocument() : document;
      if (doc) {
        const existing = doc.querySelector(`[data-injected-id="${item.id}"]`);
        if (existing) continue;
        let success = false;
        try {
          success = !!doc.querySelector(item.parentSelector);
        } catch {}
        if (!success && item.attributes?._fallbackSelector) {
          const fallbackItem = { ...item, parentSelector: item.attributes._fallbackSelector };
          injectElement(fallbackItem, doc);
        } else {
          injectElement(item, doc);
        }
      }
    }
  }, []);

  useEffect(() => {
    if (savedOverrides?.live_editor) {
      const loaded: Record<string, CustomOverride> = {};
      for (const [key, val] of Object.entries(savedOverrides.live_editor)) {
        if (key === '__injected_elements__') {
          const items = val as unknown as InjectedElement[];
          if (Array.isArray(items)) {
            setInjectedElements(items);
            injectedRef.current = items;
            setTimeout(() => applyInjectedElements(items), 500);
          }
          continue;
        }
        const override = val as CustomOverride;
        if (!override.context) {
          if (key.startsWith('main::') || key.startsWith('iframe::')) {
            override.context = key.startsWith('iframe::') ? 'iframe' : 'main';
          } else {
            override.context = 'main';
          }
        }
        loaded[key] = override;
      }
      setOverrides(loaded);
      overridesRef.current = loaded;
      applyOverrides(loaded);
    }
  }, [savedOverrides, applyOverrides, applyInjectedElements]);

  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    let iframeObserver: MutationObserver | null = null;

    const reapply = () => {
      if (isApplyingRef.current) return;
      isApplyingRef.current = true;
      if (Object.keys(overridesRef.current).length > 0) {
        applyOverrides(overridesRef.current);
      }
      if (injectedRef.current.length > 0) {
        applyInjectedElements(injectedRef.current);
      }
      setTimeout(() => { isApplyingRef.current = false; }, 100);
    };
    const debouncedReapply = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(reapply, 500);
    };
    const observer = new MutationObserver(debouncedReapply);
    observer.observe(document.body, { childList: true, subtree: true });

    const observeIframe = () => {
      try {
        const iframeDoc = getIframeDocument();
        if (iframeDoc && iframeDoc.body) {
          if (iframeObserver) iframeObserver.disconnect();
          iframeObserver = new MutationObserver(debouncedReapply);
          iframeObserver.observe(iframeDoc.body, { childList: true, subtree: true });
        }
      } catch {}
    };

    const iframe = document.querySelector('iframe[title="النظام"]') as HTMLIFrameElement;
    let lastIframeDoc: Document | null = null;
    const onIframeLoad = () => {
      setTimeout(() => {
        observeIframe();
        if (Object.keys(overridesRef.current).length > 0) {
          applyOverrides(overridesRef.current);
        }
        if (injectedRef.current.length > 0) {
          applyInjectedElements(injectedRef.current);
        }
        lastIframeDoc = getIframeDocument();
      }, 300);
    };
    if (iframe) {
      iframe.addEventListener('load', onIframeLoad);
      observeIframe();
      lastIframeDoc = getIframeDocument();
    }

    const iframePollInterval = setInterval(() => {
      try {
        const currentDoc = getIframeDocument();
        if (currentDoc && currentDoc !== lastIframeDoc) {
          lastIframeDoc = currentDoc;
          observeIframe();
          if (Object.keys(overridesRef.current).length > 0) {
            applyOverrides(overridesRef.current);
          }
          if (injectedRef.current.length > 0) {
            applyInjectedElements(injectedRef.current);
          }
        }
      } catch {}
    }, 2000);

    return () => {
      observer.disconnect();
      if (iframeObserver) iframeObserver.disconnect();
      if (debounceTimer) clearTimeout(debounceTimer);
      clearInterval(iframePollInterval);
      if (iframe) iframe.removeEventListener('load', onIframeLoad);
    };
  }, [applyOverrides, applyInjectedElements]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (!editMode || isDragging) return;
    if (panelRef.current?.contains(e.target as Node)) return;

    const el = e.target as HTMLElement;
    if (el.closest('.live-editor-panel') || el.closest('.live-editor-fab')) return;

    if (highlightedElement && highlightedElement !== el) {
      highlightedElement.style.outline = '';
      highlightedElement.style.outlineOffset = '';
    }

    el.style.outline = '2px dashed #f59e0b';
    el.style.outlineOffset = '2px';
    setHighlightedElement(el);
  }, [editMode, isDragging, highlightedElement]);

  const handleDoubleClick = useCallback((e: MouseEvent) => {
    if (!editMode) return;
    const el = e.target as HTMLElement;
    if (el.closest('.live-editor-panel') || el.closest('.live-editor-fab')) return;

    e.preventDefault();
    e.stopPropagation();

    if (highlightedElement) {
      highlightedElement.style.outline = '';
      highlightedElement.style.outlineOffset = '';
    }

    el.style.outline = '3px solid #f59e0b';
    el.style.outlineOffset = '3px';

    const inIframe = isElementInIframe(el);
    const iframeDoc = inIframe ? el.ownerDocument : null;
    const rootBody = inIframe && iframeDoc ? iframeDoc.body : undefined;

    const rect = el.getBoundingClientRect();
    const computedView = inIframe && iframeDoc?.defaultView ? iframeDoc.defaultView : window;
    const computed = computedView.getComputedStyle(el);
    const path = getElementPath(el, rootBody);

    const editableEl: EditableElement = {
      element: el,
      rect,
      tagName: el.tagName.toLowerCase(),
      text: el.textContent?.trim().substring(0, 100) || '',
      computedStyles: {
        color: computed.color,
        backgroundColor: computed.backgroundColor,
        fontSize: computed.fontSize,
        fontWeight: computed.fontWeight,
        fontStyle: computed.fontStyle,
        textAlign: computed.textAlign,
        borderRadius: computed.borderRadius,
        padding: computed.padding,
        margin: computed.margin,
        textDecoration: computed.textDecoration,
        display: computed.display,
      },
      path,
      id: path,
    };

    setSelectedElement(editableEl);
    setShowCodeInjection(false);
    setCodeInjection({ htmlCode: '', cssCode: '' });
    setEditValues({
      color: rgbToHex(computed.color),
      backgroundColor: rgbToHex(computed.backgroundColor),
      fontSize: parseInt(computed.fontSize) + '',
      fontWeight: computed.fontWeight === '700' || computed.fontWeight === 'bold' ? 'bold' : 'normal',
      textContent: el.innerText?.trim().substring(0, 200) || '',
      textAlign: computed.textAlign || 'right',
      borderRadius: parseInt(computed.borderRadius) + '',
      visible: computed.display !== 'none',
      fontStyle: computed.fontStyle || 'normal',
      textDecoration: computed.textDecoration?.includes('underline') ? 'underline' : 'none',
    });

    let adjustedRect = rect;
    if (inIframe) {
      const iframe = document.querySelector('iframe[title="النظام"]') as HTMLIFrameElement;
      if (iframe) {
        const iframeRect = iframe.getBoundingClientRect();
        adjustedRect = {
          ...rect,
          top: rect.top + iframeRect.top,
          bottom: rect.bottom + iframeRect.top,
          left: rect.left + iframeRect.left,
          right: rect.right + iframeRect.left,
          x: rect.x + iframeRect.left,
          y: rect.y + iframeRect.top,
        } as DOMRect;
      }
    }
    const panelX = Math.min(adjustedRect.right + 15, window.innerWidth - 340);
    const panelY = Math.max(10, Math.min(adjustedRect.top, window.innerHeight - 500));
    setPanelPosition({ top: panelY, left: panelX });
    setPanelMinimized(false);
  }, [editMode, highlightedElement]);

  const handleMouseLeave = useCallback((e: MouseEvent) => {
    if (!editMode) return;
    const el = e.target as HTMLElement;
    if (el === selectedElement?.element) return;
    el.style.outline = '';
    el.style.outlineOffset = '';
  }, [editMode, selectedElement]);

  useEffect(() => {
    if (editMode) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('dblclick', handleDoubleClick);
      document.addEventListener('mouseout', handleMouseLeave);

      let lastAttachedDoc: Document | null = null;
      const attachToIframe = () => {
        const iframeDoc = getIframeDocument();
        if (iframeDoc && iframeDoc !== lastAttachedDoc) {
          if (lastAttachedDoc) {
            try {
              lastAttachedDoc.removeEventListener('mousemove', handleMouseMove);
              lastAttachedDoc.removeEventListener('dblclick', handleDoubleClick);
              lastAttachedDoc.removeEventListener('mouseout', handleMouseLeave);
            } catch {}
          }
          iframeDoc.addEventListener('mousemove', handleMouseMove);
          iframeDoc.addEventListener('dblclick', handleDoubleClick);
          iframeDoc.addEventListener('mouseout', handleMouseLeave);
          lastAttachedDoc = iframeDoc;
        }
      };
      attachToIframe();

      const iframe = document.querySelector('iframe[title="النظام"]') as HTMLIFrameElement;
      const onIframeLoad = () => attachToIframe();
      if (iframe) {
        iframe.addEventListener('load', onIframeLoad);
      }

      const pollInterval = setInterval(() => {
        attachToIframe();
      }, 2000);

      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('dblclick', handleDoubleClick);
        document.removeEventListener('mouseout', handleMouseLeave);
        if (lastAttachedDoc) {
          try {
            lastAttachedDoc.removeEventListener('mousemove', handleMouseMove);
            lastAttachedDoc.removeEventListener('dblclick', handleDoubleClick);
            lastAttachedDoc.removeEventListener('mouseout', handleMouseLeave);
          } catch {}
        }
        if (iframe) {
          iframe.removeEventListener('load', onIframeLoad);
        }
        clearInterval(pollInterval);
      };
    }
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('dblclick', handleDoubleClick);
      document.removeEventListener('mouseout', handleMouseLeave);
    };
  }, [editMode, handleMouseMove, handleDoubleClick, handleMouseLeave]);

  const autoSaveTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const autoSave = useCallback((newOverrides: Record<string, CustomOverride>) => {
    if (autoSaveTimeout.current) clearTimeout(autoSaveTimeout.current);
    autoSaveTimeout.current = setTimeout(() => {
      saveMutation.mutate(newOverrides);
      applyOverrides(newOverrides);
    }, 800);
  }, [saveMutation, applyOverrides]);

  const applyChange = (prop: string, value: string) => {
    if (!selectedElement) return;

    const cssProp = prop.replace(/([A-Z])/g, '-$1').toLowerCase();

    selectedElement.element.style.setProperty(cssProp, value, 'important');

    const path = selectedElement.path;
    const inIframe = isElementInIframe(selectedElement.element);
    const ctx: 'main' | 'iframe' = inIframe ? 'iframe' : 'main';
    const overrideKey = `${ctx}::${path}`;
    const existing = overrides[overrideKey] || { selector: path, styles: {}, context: ctx };
    existing.styles = { ...existing.styles, [cssProp]: value };
    existing.context = ctx;
    const newOverrides = { ...overrides, [overrideKey]: existing };
    setOverrides(newOverrides);
    overridesRef.current = newOverrides;
    setHasChanges(true);
    autoSave(newOverrides);
  };

  const applyTextChange = (text: string) => {
    if (!selectedElement) return;
    if (selectedElement.element.childElementCount === 0) {
      selectedElement.element.textContent = text;
    }
    const path = selectedElement.path;
    const inIframe = isElementInIframe(selectedElement.element);
    const ctx: 'main' | 'iframe' = inIframe ? 'iframe' : 'main';
    const overrideKey = `${ctx}::${path}`;
    const existing = overrides[overrideKey] || { selector: path, styles: {}, context: ctx };
    existing.textContent = text;
    existing.context = ctx;
    const newOverrides = { ...overrides, [overrideKey]: existing };
    setOverrides(newOverrides);
    overridesRef.current = newOverrides;
    setHasChanges(true);
    autoSave(newOverrides);
  };

  const toggleVisibility = () => {
    if (!selectedElement) return;
    const isVisible = selectedElement.element.style.display !== 'none';
    if (isVisible) {
      selectedElement.element.style.display = 'none';
    } else {
      selectedElement.element.style.display = '';
    }
    const path = selectedElement.path;
    const inIframe = isElementInIframe(selectedElement.element);
    const ctx: 'main' | 'iframe' = inIframe ? 'iframe' : 'main';
    const overrideKey = `${ctx}::${path}`;
    const existing = overrides[overrideKey] || { selector: path, styles: {}, context: ctx };
    existing.visible = !isVisible;
    existing.context = ctx;
    const newOverrides = { ...overrides, [overrideKey]: existing };
    setOverrides(newOverrides);
    overridesRef.current = newOverrides;
    setEditValues(prev => ({ ...prev, visible: !isVisible }));
    setHasChanges(true);
    autoSave(newOverrides);
  };

  const injectCodeToElement = () => {
    if (!selectedElement || (!codeInjection.htmlCode.trim() && !codeInjection.cssCode.trim())) return;

    const inIframe = isElementInIframe(selectedElement.element);
    const ctx: 'main' | 'iframe' = inIframe ? 'iframe' : 'main';
    const doc = inIframe ? getIframeDocument() : document;
    if (!doc) return;

    const targetId = `inject-target-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    selectedElement.element.setAttribute('data-inject-target', targetId);
    const parentPath = getElementPath(selectedElement.element, inIframe ? (doc as Document).body || undefined : undefined);

    const newItem: InjectedElement = {
      id: `inj_code_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      type: 'html',
      parentSelector: `[data-inject-target="${targetId}"]`,
      parentContext: ctx,
      content: '',
      styles: {},
      position: 'append',
      attributes: { _fallbackSelector: parentPath },
      htmlCode: codeInjection.htmlCode,
      cssCode: codeInjection.cssCode,
    };

    const el = createDomElement(newItem, doc);
    if (!el) return;

    selectedElement.element.appendChild(el);

    const updated = [...injectedRef.current, newItem];
    setInjectedElements(updated);
    injectedRef.current = updated;
    setHasChanges(true);
    saveInjectedMutation.mutate(updated);
    setShowCodeInjection(false);
    setCodeInjection({ htmlCode: '', cssCode: '' });
  };

  const addNewElement = () => {
    if (!addConfig.type || !selectedElement) return;

    const typeInfo = ELEMENT_TYPES.find(t => t.type === addConfig.type);
    if (!typeInfo) return;

    if (addConfig.type === 'page' && !addConfig.pageRoute?.trim()) {
      alert('يجب تحديد مسار الصفحة');
      return;
    }

    if (addConfig.type === 'page' && addConfig.pageRoute) {
      const existingPages = injectedElements.filter(
        el => el.type === 'page' && el.pageRoute === addConfig.pageRoute
      );
      if (existingPages.length > 0) {
        alert(`المسار "${addConfig.pageRoute}" مستخدم بالفعل في صفحة أخرى`);
        return;
      }
    }

    const inIframe = isElementInIframe(selectedElement.element);
    const ctx: 'main' | 'iframe' = inIframe ? 'iframe' : 'main';
    const doc = inIframe ? getIframeDocument() : document;
    if (!doc) return;

    const targetId = `inject-target-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    selectedElement.element.setAttribute('data-inject-target', targetId);

    const parentPath = getElementPath(selectedElement.element, inIframe ? (doc as Document).body || undefined : undefined);

    const customStyles = { ...typeInfo.defaultStyles };
    if (addConfig.bgColor) customStyles['background-color'] = addConfig.bgColor;
    if (addConfig.textColor) customStyles['color'] = addConfig.textColor;
    if (addConfig.fontSize) customStyles['font-size'] = addConfig.fontSize + 'px';
    if (addConfig.borderRadius) customStyles['border-radius'] = addConfig.borderRadius + 'px';
    if (addConfig.padding) customStyles['padding'] = addConfig.padding + 'px';
    if (addConfig.width) customStyles['width'] = addConfig.width;
    if (addConfig.textAlign) customStyles['text-align'] = addConfig.textAlign;
    if (addConfig.borderStyle === 'none') {
      customStyles['border'] = 'none';
      delete customStyles['border-top'];
    } else if (addConfig.borderStyle) {
      const defaultBorderColor = typeInfo.defaultStyles['border']?.match(/#[0-9a-fA-F]{3,8}|rgb[a]?\([^)]+\)/)?.[0];
      customStyles['border'] = `2px ${addConfig.borderStyle} ${addConfig.borderColor || defaultBorderColor || '#d97706'}`;
    }

    const newItem: InjectedElement = {
      id: `inj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      type: addConfig.type,
      parentSelector: `[data-inject-target="${targetId}"]`,
      parentContext: ctx,
      content: addConfig.content || typeInfo.defaultContent,
      styles: customStyles,
      position: addConfig.position,
      attributes: { _fallbackSelector: parentPath },
    };

    if (addConfig.type === 'link') {
      newItem.attributes = { ...newItem.attributes, href: addConfig.linkUrl || '#' };
    }
    if (addConfig.type === 'input') {
      newItem.attributes = { ...newItem.attributes, type: addConfig.inputType || 'text' };
      if (addConfig.placeholder) {
        newItem.content = addConfig.placeholder;
      }
    }
    if (addConfig.type === 'html' || addConfig.type === 'page') {
      newItem.htmlCode = addConfig.htmlCode;
      newItem.cssCode = addConfig.cssCode;
      if (addConfig.type === 'page' && addConfig.pageRoute) {
        newItem.pageRoute = addConfig.pageRoute;
      }
    }

    const el = createDomElement(newItem, doc);
    if (!el) return;

    const target = selectedElement.element;
    switch (addConfig.position) {
      case 'prepend':
        target.prepend(el);
        break;
      case 'append':
        target.appendChild(el);
        break;
      case 'before':
        target.parentElement?.insertBefore(el, target);
        break;
      case 'after':
        target.parentElement?.insertBefore(el, target.nextSibling);
        break;
      default:
        target.appendChild(el);
    }

    const updated = [...injectedElements, newItem];
    setInjectedElements(updated);
    injectedRef.current = updated;
    saveInjectedMutation.mutate(updated);
    setShowAddPanel(false);
    setAddConfig({ ...defaultAddConfig });
  };

  const removeInjectedElement = (id: string) => {
    document.querySelector(`[data-injected-id="${id}"]`)?.remove();
    try {
      const iframeDoc = getIframeDocument();
      iframeDoc?.querySelector(`[data-injected-id="${id}"]`)?.remove();
    } catch {}

    const updated = injectedElements.filter(e => e.id !== id);
    setInjectedElements(updated);
    injectedRef.current = updated;
    saveInjectedMutation.mutate(updated);
  };

  const saveChanges = () => {
    saveMutation.mutate(overrides);
    applyOverrides(overrides);
  };

  const resetAll = async () => {
    if (!window.confirm('هل تريد إعادة تعيين جميع التعديلات والعناصر المضافة؟')) return;
    try {
      const res = await fetch('/api/admin/customizations/live_editor', { credentials: 'include' });
      if (res.ok) {
        const items = await res.json();
        for (const item of items) {
          if (item.id) {
            await apiRequest('DELETE', `/api/admin/customizations/${item.id}`);
          }
        }
      }
    } catch {}
    try {
      await apiRequest('POST', '/api/admin/customizations', {
        category: 'live_editor',
        key: '__injected_elements__',
        value: [],
      });
    } catch {}
    setOverrides({});
    overridesRef.current = {};
    const styleEl = document.getElementById('live-editor-styles');
    if (styleEl) styleEl.textContent = '';
    try {
      const iframeDoc = getIframeDocument();
      if (iframeDoc) {
        const iframeStyleEl = iframeDoc.getElementById('live-editor-styles');
        if (iframeStyleEl) iframeStyleEl.textContent = '';
      }
    } catch {}
    document.querySelectorAll('[data-injected]').forEach(el => el.remove());
    try {
      const iframeDoc = getIframeDocument();
      if (iframeDoc) {
        iframeDoc.querySelectorAll('[data-injected]').forEach(el => el.remove());
      }
    } catch {}
    setInjectedElements([]);
    injectedRef.current = [];
    setHasChanges(false);
    setSelectedElement(null);
    queryClient.invalidateQueries({ queryKey: ['/api/customizations/active'] });
    window.location.reload();
  };

  const closeEditor = () => {
    document.querySelectorAll('[style*="outline"]').forEach(el => {
      (el as HTMLElement).style.outline = '';
      (el as HTMLElement).style.outlineOffset = '';
    });
    try {
      const iframeDoc = getIframeDocument();
      if (iframeDoc) {
        iframeDoc.querySelectorAll('[style*="outline"]').forEach(el => {
          (el as HTMLElement).style.outline = '';
          (el as HTMLElement).style.outlineOffset = '';
        });
      }
    } catch {}
    setSelectedElement(null);
    setHighlightedElement(null);
    setEditMode(false);
  };

  const handlePanelMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.editor-control')) return;
    setIsDragging(true);
    setDragOffset({
      x: e.clientX - panelPosition.left,
      y: e.clientY - panelPosition.top
    });
  };

  useEffect(() => {
    if (!isDragging) return;
    const handleMove = (e: MouseEvent) => {
      setPanelPosition({
        left: Math.max(0, Math.min(e.clientX - dragOffset.x, window.innerWidth - 320)),
        top: Math.max(0, Math.min(e.clientY - dragOffset.y, window.innerHeight - 100)),
      });
    };
    const handleUp = () => setIsDragging(false);
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [isDragging, dragOffset]);

  if (!user || user.role !== 'superadmin') return null;

  const getElementLabel = (el: EditableElement) => {
    const tagMap: Record<string, string> = {
      button: 'زر',
      a: 'رابط',
      h1: 'عنوان رئيسي',
      h2: 'عنوان فرعي',
      h3: 'عنوان',
      p: 'فقرة',
      span: 'نص',
      div: 'قسم',
      input: 'حقل إدخال',
      img: 'صورة',
      nav: 'شريط التنقل',
      td: 'خلية جدول',
      th: 'عنوان جدول',
      tr: 'صف جدول',
      label: 'تسمية',
      li: 'عنصر قائمة',
      ul: 'قائمة',
      select: 'قائمة منسدلة',
      textarea: 'مربع نص',
      table: 'جدول',
      section: 'قسم',
      header: 'رأس الصفحة',
      footer: 'تذييل',
      main: 'المحتوى الرئيسي',
      svg: 'أيقونة',
    };
    return tagMap[el.tagName] || el.tagName;
  };

  return (
    <>
      {!editMode && (
        <button
          onClick={() => setEditMode(true)}
          className="live-editor-fab fixed bottom-6 left-6 z-[9999] bg-gradient-to-r from-amber-500 to-amber-600 text-black rounded-full p-4 shadow-2xl hover:shadow-amber-500/50 hover:scale-110 transition-all duration-300 group"
          title="وضع التعديل المباشر"
        >
          <Paintbrush className="h-6 w-6" />
          <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 bg-black text-white text-xs px-3 py-1.5 rounded-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity">
            تعديل مباشر
          </span>
        </button>
      )}

      {editMode && (
        <>
          <div className="fixed top-0 left-0 right-0 z-[9998] bg-gradient-to-r from-amber-600 via-amber-500 to-amber-600 text-black px-4 py-2 flex items-center justify-between shadow-lg">
            <div className="flex items-center gap-3">
              <Paintbrush className="h-5 w-5" />
              <span className="font-bold text-sm">وضع التعديل المباشر</span>
              <span className="text-xs bg-black/20 px-2 py-0.5 rounded">اضغط مرتين على أي عنصر لتعديله</span>
            </div>
            <div className="flex items-center gap-2">
              {saveMutation.isPending && (
                <span className="text-xs bg-black/20 text-black px-2 py-1 rounded-lg flex items-center gap-1">
                  <div className="h-3 w-3 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  جاري الحفظ...
                </span>
              )}
              {!hasChanges && !saveMutation.isPending && Object.keys(overrides).length > 0 && (
                <span className="text-xs bg-green-600/20 text-green-800 px-2 py-1 rounded-lg flex items-center gap-1">
                  <Save className="h-3 w-3" />
                  محفوظ
                </span>
              )}
              <button
                onClick={resetAll}
                className="bg-black/20 text-black px-3 py-1 rounded-lg text-sm flex items-center gap-1 hover:bg-black/30"
              >
                <RotateCcw className="h-3 w-3" />
                إعادة تعيين
              </button>
              <button
                onClick={closeEditor}
                className="bg-red-600 text-white px-3 py-1 rounded-lg text-sm flex items-center gap-1 hover:bg-red-700"
              >
                <X className="h-3 w-3" />
                إغلاق
              </button>
            </div>
          </div>
          <div className="h-10" />
        </>
      )}

      {editMode && selectedElement && (
        <div
          ref={panelRef}
          className="live-editor-panel fixed z-[9999] select-none"
          style={{
            top: panelPosition.top,
            left: panelPosition.left,
            width: 320,
          }}
        >
          <div
            className="bg-gray-950 border border-amber-500/30 rounded-xl shadow-2xl shadow-black/50 overflow-hidden"
            style={{ direction: 'rtl' }}
          >
            <div
              onMouseDown={handlePanelMouseDown}
              className="bg-gradient-to-r from-amber-600 to-amber-500 px-4 py-2.5 flex items-center justify-between cursor-move"
            >
              <div className="flex items-center gap-2 text-black">
                <GripVertical className="h-4 w-4 opacity-60" />
                <Settings className="h-4 w-4" />
                <span className="text-sm font-bold">{getElementLabel(selectedElement)}</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPanelMinimized(!panelMinimized)}
                  className="editor-control text-black/70 hover:text-black p-1 rounded"
                >
                  {panelMinimized ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
                </button>
                <button
                  onClick={() => {
                    selectedElement.element.style.outline = '';
                    selectedElement.element.style.outlineOffset = '';
                    setSelectedElement(null);
                  }}
                  className="editor-control text-black/70 hover:text-black p-1 rounded"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {selectedElement.text && (
              <div className="px-4 py-1.5 bg-gray-900 border-b border-gray-800">
                <p className="text-xs text-gray-500 truncate" dir="rtl">
                  {selectedElement.text.substring(0, 50)}
                </p>
              </div>
            )}

            {!panelMinimized && (
              <div className="p-4 space-y-4 max-h-[60vh] overflow-y-auto custom-scrollbar">
                {selectedElement.element.childElementCount === 0 && selectedElement.tagName !== 'svg' && selectedElement.tagName !== 'img' && (
                  <div>
                    <label className="text-xs text-amber-500 font-medium mb-1.5 flex items-center gap-1">
                      <Type className="h-3 w-3" />
                      النص
                    </label>
                    <textarea
                      value={editValues.textContent}
                      onChange={e => {
                        setEditValues(prev => ({ ...prev, textContent: e.target.value }));
                        applyTextChange(e.target.value);
                      }}
                      className="editor-control w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none resize-none"
                      rows={2}
                      dir="rtl"
                    />
                  </div>
                )}

                <div>
                  <label className="text-xs text-amber-500 font-medium mb-1.5 flex items-center gap-1">
                    <Palette className="h-3 w-3" />
                    الألوان
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-gray-500 block mb-1">لون النص</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={editValues.color}
                          onChange={e => {
                            setEditValues(prev => ({ ...prev, color: e.target.value }));
                            applyChange('color', e.target.value);
                          }}
                          className="editor-control w-8 h-8 rounded cursor-pointer border border-gray-700"
                        />
                        <span className="text-[10px] text-gray-400 font-mono">{editValues.color}</span>
                      </div>
                    </div>
                    <div>
                      <span className="text-[10px] text-gray-500 block mb-1">لون الخلفية</span>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={editValues.backgroundColor}
                          onChange={e => {
                            setEditValues(prev => ({ ...prev, backgroundColor: e.target.value }));
                            applyChange('backgroundColor', e.target.value);
                          }}
                          className="editor-control w-8 h-8 rounded cursor-pointer border border-gray-700"
                        />
                        <span className="text-[10px] text-gray-400 font-mono">{editValues.backgroundColor}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-1 mt-2 flex-wrap">
                    {['#d97706', '#ef4444', '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899', '#06b6d4', '#ffffff', '#000000'].map(c => (
                      <button
                        key={c}
                        onClick={() => {
                          setEditValues(prev => ({ ...prev, color: c }));
                          applyChange('color', c);
                        }}
                        className="editor-control w-5 h-5 rounded-full border border-gray-600 hover:scale-125 transition-transform"
                        style={{ backgroundColor: c }}
                        title={c}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs text-amber-500 font-medium mb-1.5 flex items-center gap-1">
                    <Type className="h-3 w-3" />
                    الخط
                  </label>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[10px] text-gray-500">الحجم</span>
                    <input
                      type="range"
                      min="8"
                      max="72"
                      value={editValues.fontSize}
                      onChange={e => {
                        setEditValues(prev => ({ ...prev, fontSize: e.target.value }));
                        applyChange('fontSize', e.target.value + 'px');
                      }}
                      className="editor-control flex-1 accent-amber-500"
                    />
                    <span className="text-xs text-gray-400 w-8">{editValues.fontSize}px</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        const newWeight = editValues.fontWeight === 'bold' ? 'normal' : 'bold';
                        setEditValues(prev => ({ ...prev, fontWeight: newWeight }));
                        applyChange('fontWeight', newWeight);
                      }}
                      className={`editor-control p-1.5 rounded ${editValues.fontWeight === 'bold' ? 'bg-amber-500/20 text-amber-500' : 'text-gray-400 hover:bg-gray-800'}`}
                    >
                      <Bold className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        const newStyle = editValues.fontStyle === 'italic' ? 'normal' : 'italic';
                        setEditValues(prev => ({ ...prev, fontStyle: newStyle }));
                        applyChange('fontStyle', newStyle);
                      }}
                      className={`editor-control p-1.5 rounded ${editValues.fontStyle === 'italic' ? 'bg-amber-500/20 text-amber-500' : 'text-gray-400 hover:bg-gray-800'}`}
                    >
                      <Italic className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        const newDec = editValues.textDecoration === 'underline' ? 'none' : 'underline';
                        setEditValues(prev => ({ ...prev, textDecoration: newDec }));
                        applyChange('textDecoration', newDec);
                      }}
                      className={`editor-control p-1.5 rounded ${editValues.textDecoration === 'underline' ? 'bg-amber-500/20 text-amber-500' : 'text-gray-400 hover:bg-gray-800'}`}
                    >
                      <Underline className="h-3.5 w-3.5" />
                    </button>
                    <div className="w-px h-5 bg-gray-700 mx-1" />
                    <button
                      onClick={() => { setEditValues(prev => ({ ...prev, textAlign: 'right' })); applyChange('textAlign', 'right'); }}
                      className={`editor-control p-1.5 rounded ${editValues.textAlign === 'right' ? 'bg-amber-500/20 text-amber-500' : 'text-gray-400 hover:bg-gray-800'}`}
                    >
                      <AlignRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => { setEditValues(prev => ({ ...prev, textAlign: 'center' })); applyChange('textAlign', 'center'); }}
                      className={`editor-control p-1.5 rounded ${editValues.textAlign === 'center' ? 'bg-amber-500/20 text-amber-500' : 'text-gray-400 hover:bg-gray-800'}`}
                    >
                      <AlignCenter className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => { setEditValues(prev => ({ ...prev, textAlign: 'left' })); applyChange('textAlign', 'left'); }}
                      className={`editor-control p-1.5 rounded ${editValues.textAlign === 'left' ? 'bg-amber-500/20 text-amber-500' : 'text-gray-400 hover:bg-gray-800'}`}
                    >
                      <AlignLeft className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-amber-500 font-medium mb-1.5 flex items-center gap-1">
                    <Square className="h-3 w-3" />
                    الشكل
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-gray-500">الاستدارة</span>
                    <input
                      type="range"
                      min="0"
                      max="50"
                      value={editValues.borderRadius}
                      onChange={e => {
                        setEditValues(prev => ({ ...prev, borderRadius: e.target.value }));
                        applyChange('borderRadius', e.target.value + 'px');
                      }}
                      className="editor-control flex-1 accent-amber-500"
                    />
                    <span className="text-xs text-gray-400 w-8">{editValues.borderRadius}px</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-gray-800">
                  <button
                    onClick={toggleVisibility}
                    className={`editor-control flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs ${
                      editValues.visible
                        ? 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                        : 'bg-red-500/20 text-red-400'
                    }`}
                  >
                    {editValues.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                    {editValues.visible ? 'إخفاء العنصر' : 'إظهار العنصر'}
                  </button>
                </div>

                <div className="pt-2 border-t border-gray-800 space-y-1.5">
                  <button
                    onClick={() => { setShowAddPanel(!showAddPanel); setShowCodeInjection(false); }}
                    className="editor-control w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm bg-gradient-to-r from-amber-600 to-amber-500 text-black font-bold hover:from-amber-500 hover:to-amber-400 transition-all"
                  >
                    <Plus className="h-4 w-4" />
                    إضافة عنصر جديد هنا
                  </button>
                  <button
                    onClick={() => { setShowCodeInjection(!showCodeInjection); setShowAddPanel(false); }}
                    className={`editor-control w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm font-bold transition-all ${
                      showCodeInjection 
                        ? 'bg-purple-500/20 text-purple-400 border border-purple-500/50' 
                        : 'bg-gray-800 text-purple-400 border border-gray-700 hover:bg-gray-700 hover:border-purple-500/30'
                    }`}
                  >
                    <Code className="h-4 w-4" />
                    حقن كود مخصص
                  </button>
                </div>

                {showCodeInjection && (
                  <div className="pt-2 border-t border-gray-800 space-y-2">
                    <label className="text-xs text-purple-400 font-medium flex items-center gap-1">
                      <Code className="h-3 w-3" />
                      حقن كود HTML/CSS في العنصر المحدد
                    </label>
                    <p className="text-[10px] text-gray-500">الكود سيُضاف داخل العنصر اللي اخترته</p>
                    <div>
                      <label className="text-[10px] text-green-400 font-medium block mb-1">كود HTML</label>
                      <textarea
                        value={codeInjection.htmlCode}
                        onChange={e => setCodeInjection(prev => ({ ...prev, htmlCode: e.target.value }))}
                        className="editor-control w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-xs text-green-400 focus:border-purple-500 focus:outline-none resize-y font-mono"
                        dir="ltr"
                        rows={6}
                        placeholder="<div class='my-section'>&#10;  <h2>عنوان</h2>&#10;  <p>محتوى</p>&#10;</div>"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-blue-400 font-medium block mb-1">كود CSS (اختياري)</label>
                      <textarea
                        value={codeInjection.cssCode}
                        onChange={e => setCodeInjection(prev => ({ ...prev, cssCode: e.target.value }))}
                        className="editor-control w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-xs text-blue-400 focus:border-purple-500 focus:outline-none resize-y font-mono"
                        dir="ltr"
                        rows={4}
                        placeholder=".my-section {&#10;  padding: 20px;&#10;  background: #1a1a2e;&#10;}"
                      />
                    </div>
                    <button
                      onClick={injectCodeToElement}
                      disabled={!codeInjection.htmlCode.trim() && !codeInjection.cssCode.trim()}
                      className="editor-control w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm bg-gradient-to-r from-purple-600 to-purple-500 text-white font-bold hover:from-purple-500 hover:to-purple-400 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Plus className="h-4 w-4" />
                      حقن الكود
                    </button>
                  </div>
                )}

                {showAddPanel && (
                  <div className="pt-2 border-t border-gray-800 space-y-3">
                    <label className="text-xs text-amber-500 font-medium flex items-center gap-1">
                      <Layers className="h-3 w-3" />
                      اختر نوع العنصر
                    </label>
                    <div className="grid grid-cols-4 gap-1">
                      {ELEMENT_TYPES.map(et => {
                        const Icon = et.icon;
                        return (
                          <button
                            key={et.type}
                            onClick={() => {
                              const ds = et.defaultStyles;
                              const isCodeType = et.type === 'html' || et.type === 'page';
                              setAddConfig(prev => ({
                                ...prev,
                                type: et.type,
                                content: et.defaultContent,
                                codeMode: isCodeType,
                                htmlCode: isCodeType ? prev.htmlCode || '' : '',
                                cssCode: isCodeType ? prev.cssCode || '' : '',
                                pageRoute: '',
                                bgColor: ds['background-color'] || '',
                                textColor: ds['color'] || '',
                                fontSize: ds['font-size'] ? ds['font-size'].replace('px', '') : '',
                                borderRadius: ds['border-radius'] ? ds['border-radius'].replace('px', '') : '',
                                padding: ds['padding'] ? ds['padding'].replace('px', '').split(' ')[0] : '',
                                borderStyle: ds['border']?.includes('dashed') ? 'dashed' : ds['border']?.includes('solid') ? 'solid' : ds['border']?.includes('dotted') ? 'dotted' : '',
                                borderColor: ds['border']?.match(/#[0-9a-fA-F]{3,8}/)?.[0] || '',
                                textAlign: ds['text-align'] || 'right',
                                width: ds['width'] || '',
                              }));
                            }}
                            className={`editor-control flex flex-col items-center gap-1 p-2 rounded-lg text-[10px] transition-all ${
                              addConfig.type === et.type
                                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/50'
                                : 'bg-gray-800 text-gray-400 hover:bg-gray-700 border border-transparent'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                            {et.label}
                          </button>
                        );
                      })}
                    </div>

                    {addConfig.type && (
                      <div className="space-y-2">
                        {(addConfig.type === 'html' || addConfig.type === 'page') ? (
                          <div className="space-y-2">
                            {addConfig.type === 'page' && (
                              <div>
                                <label className="text-[10px] text-gray-500 block mb-1">اسم الصفحة / المسار</label>
                                <input
                                  type="text"
                                  value={addConfig.pageRoute}
                                  onChange={e => setAddConfig(prev => ({ ...prev, pageRoute: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase() }))}
                                  className="editor-control w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-white focus:border-amber-500 focus:outline-none"
                                  dir="ltr"
                                  placeholder="مثال: custom-page"
                                />
                                {addConfig.pageRoute && (
                                  <div className="mt-1 text-[10px] text-amber-400/70 flex items-center gap-1" dir="ltr">
                                    <span>URL:</span>
                                    <span className="text-amber-300 font-mono">/page/{addConfig.pageRoute}</span>
                                  </div>
                                )}
                              </div>
                            )}
                            <div>
                              <label className="text-[10px] text-amber-400 font-medium flex items-center gap-1 mb-1">
                                <Code className="h-3 w-3" />
                                كود HTML
                              </label>
                              <textarea
                                value={addConfig.htmlCode}
                                onChange={e => setAddConfig(prev => ({ ...prev, htmlCode: e.target.value }))}
                                className="editor-control w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-xs text-green-400 focus:border-amber-500 focus:outline-none resize-y font-mono"
                                dir="ltr"
                                rows={8}
                                placeholder={'<div class="my-section">\n  <h2>عنوان القسم</h2>\n  <p>محتوى القسم هنا...</p>\n  <button class="my-btn">اضغط هنا</button>\n</div>'}
                                spellCheck={false}
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-amber-400 font-medium flex items-center gap-1 mb-1">
                                <Palette className="h-3 w-3" />
                                كود CSS (اختياري)
                              </label>
                              <textarea
                                value={addConfig.cssCode}
                                onChange={e => setAddConfig(prev => ({ ...prev, cssCode: e.target.value }))}
                                className="editor-control w-full bg-gray-900 border border-gray-700 rounded-lg px-3 py-2 text-xs text-blue-400 focus:border-amber-500 focus:outline-none resize-y font-mono"
                                dir="ltr"
                                rows={5}
                                placeholder={'.my-section {\n  background: #1a1a2e;\n  padding: 20px;\n  border-radius: 12px;\n  color: #fff;\n}\n.my-btn {\n  background: #d97706;\n  color: #000;\n  padding: 8px 20px;\n  border: none;\n  border-radius: 8px;\n  cursor: pointer;\n}'}
                                spellCheck={false}
                              />
                            </div>
                            <div className="bg-gray-800/50 rounded-lg p-2 text-[10px] text-gray-400 space-y-1">
                              <p className="text-amber-500 font-medium">نصائح:</p>
                              <p>• اكتب كود HTML عادي مع الكلاسات</p>
                              <p>• أضف CSS لتنسيق العناصر</p>
                              <p>• يمكنك استخدام أي عناصر HTML</p>
                              {addConfig.type === 'page' && <p>• الصفحة الكاملة تأخذ عرض المنطقة بالكامل</p>}
                            </div>
                          </div>
                        ) : addConfig.type !== 'divider' ? (
                          <div>
                            <label className="text-[10px] text-gray-500 block mb-1">
                              {addConfig.type === 'input' ? 'نص التلميح (placeholder)' : addConfig.type === 'section' ? 'عنوان القسم' : 'المحتوى'}
                            </label>
                            {addConfig.type === 'section' || addConfig.type === 'card' ? (
                              <textarea
                                value={addConfig.content}
                                onChange={e => setAddConfig(prev => ({ ...prev, content: e.target.value }))}
                                className="editor-control w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-white focus:border-amber-500 focus:outline-none resize-none"
                                dir="rtl"
                                rows={3}
                                placeholder={addConfig.type === 'section' ? 'اكتب محتوى القسم...' : 'اكتب محتوى البطاقة...'}
                              />
                            ) : (
                              <input
                                type="text"
                                value={addConfig.content}
                                onChange={e => setAddConfig(prev => ({ ...prev, content: e.target.value }))}
                                className="editor-control w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-white focus:border-amber-500 focus:outline-none"
                                dir="rtl"
                                placeholder={addConfig.type === 'input' ? 'أدخل نص التلميح...' : 'أدخل المحتوى...'}
                              />
                            )}
                          </div>
                        ) : null}

                        {addConfig.type === 'link' && (
                          <div>
                            <label className="text-[10px] text-gray-500 block mb-1">الرابط (URL)</label>
                            <input
                              type="text"
                              value={addConfig.linkUrl}
                              onChange={e => setAddConfig(prev => ({ ...prev, linkUrl: e.target.value }))}
                              className="editor-control w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-white focus:border-amber-500 focus:outline-none"
                              dir="ltr"
                              placeholder="https://..."
                            />
                          </div>
                        )}

                        {addConfig.type === 'input' && (
                          <div>
                            <label className="text-[10px] text-gray-500 block mb-1">نوع الحقل</label>
                            <div className="flex gap-1 flex-wrap">
                              {[
                                { value: 'text', label: 'نص' },
                                { value: 'number', label: 'رقم' },
                                { value: 'email', label: 'بريد' },
                                { value: 'tel', label: 'هاتف' },
                                { value: 'date', label: 'تاريخ' },
                                { value: 'password', label: 'كلمة سر' },
                              ].map(t => (
                                <button
                                  key={t.value}
                                  onClick={() => setAddConfig(prev => ({ ...prev, inputType: t.value }))}
                                  className={`editor-control px-2 py-0.5 rounded text-[10px] ${
                                    addConfig.inputType === t.value
                                      ? 'bg-amber-500/20 text-amber-400'
                                      : 'bg-gray-800 text-gray-400'
                                  }`}
                                >
                                  {t.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {addConfig.type !== 'html' && addConfig.type !== 'page' && (
                        <div className="pt-1 border-t border-gray-800">
                          <label className="text-[10px] text-amber-400 font-medium block mb-1.5">تخصيص المظهر</label>
                          <div className="grid grid-cols-2 gap-1.5">
                            <div>
                              <label className="text-[10px] text-gray-500 block mb-0.5">لون الخلفية</label>
                              <div className="flex items-center gap-1">
                                <input
                                  type="color"
                                  value={addConfig.bgColor || '#1a1a2e'}
                                  onChange={e => setAddConfig(prev => ({ ...prev, bgColor: e.target.value }))}
                                  className="editor-control w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                                />
                                <input
                                  type="text"
                                  value={addConfig.bgColor}
                                  onChange={e => setAddConfig(prev => ({ ...prev, bgColor: e.target.value }))}
                                  className="editor-control flex-1 bg-gray-800 border border-gray-700 rounded px-1.5 py-0.5 text-[10px] text-white"
                                  dir="ltr"
                                  placeholder="تلقائي"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="text-[10px] text-gray-500 block mb-0.5">لون النص</label>
                              <div className="flex items-center gap-1">
                                <input
                                  type="color"
                                  value={addConfig.textColor || '#ffffff'}
                                  onChange={e => setAddConfig(prev => ({ ...prev, textColor: e.target.value }))}
                                  className="editor-control w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                                />
                                <input
                                  type="text"
                                  value={addConfig.textColor}
                                  onChange={e => setAddConfig(prev => ({ ...prev, textColor: e.target.value }))}
                                  className="editor-control flex-1 bg-gray-800 border border-gray-700 rounded px-1.5 py-0.5 text-[10px] text-white"
                                  dir="ltr"
                                  placeholder="تلقائي"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-1.5 mt-1.5">
                            <div>
                              <label className="text-[10px] text-gray-500 block mb-0.5">حجم الخط</label>
                              <input
                                type="number"
                                value={addConfig.fontSize}
                                onChange={e => setAddConfig(prev => ({ ...prev, fontSize: e.target.value }))}
                                className="editor-control w-full bg-gray-800 border border-gray-700 rounded px-1.5 py-0.5 text-[10px] text-white"
                                placeholder="تلقائي"
                                min="8"
                                max="72"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-gray-500 block mb-0.5">الاستدارة</label>
                              <input
                                type="number"
                                value={addConfig.borderRadius}
                                onChange={e => setAddConfig(prev => ({ ...prev, borderRadius: e.target.value }))}
                                className="editor-control w-full bg-gray-800 border border-gray-700 rounded px-1.5 py-0.5 text-[10px] text-white"
                                placeholder="تلقائي"
                                min="0"
                                max="50"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-gray-500 block mb-0.5">المسافة الداخلية</label>
                              <input
                                type="number"
                                value={addConfig.padding}
                                onChange={e => setAddConfig(prev => ({ ...prev, padding: e.target.value }))}
                                className="editor-control w-full bg-gray-800 border border-gray-700 rounded px-1.5 py-0.5 text-[10px] text-white"
                                placeholder="تلقائي"
                                min="0"
                                max="100"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 mt-1.5">
                            <div>
                              <label className="text-[10px] text-gray-500 block mb-0.5">نوع الحدود</label>
                              <div className="flex gap-0.5">
                                {[
                                  { value: 'none', label: 'بدون' },
                                  { value: 'solid', label: 'خط' },
                                  { value: 'dashed', label: 'متقطع' },
                                  { value: 'dotted', label: 'نقاط' },
                                ].map(b => (
                                  <button
                                    key={b.value}
                                    onClick={() => setAddConfig(prev => ({ ...prev, borderStyle: b.value }))}
                                    className={`editor-control px-1 py-0.5 rounded text-[9px] flex-1 ${
                                      addConfig.borderStyle === b.value
                                        ? 'bg-amber-500/20 text-amber-400'
                                        : 'bg-gray-800 text-gray-500'
                                    }`}
                                  >
                                    {b.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div>
                              <label className="text-[10px] text-gray-500 block mb-0.5">لون الحدود</label>
                              <div className="flex items-center gap-1">
                                <input
                                  type="color"
                                  value={addConfig.borderColor || '#d97706'}
                                  onChange={e => setAddConfig(prev => ({ ...prev, borderColor: e.target.value }))}
                                  className="editor-control w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                                />
                                <input
                                  type="text"
                                  value={addConfig.borderColor}
                                  onChange={e => setAddConfig(prev => ({ ...prev, borderColor: e.target.value }))}
                                  className="editor-control flex-1 bg-gray-800 border border-gray-700 rounded px-1.5 py-0.5 text-[10px] text-white"
                                  dir="ltr"
                                  placeholder="#d97706"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="mt-1.5">
                            <label className="text-[10px] text-gray-500 block mb-0.5">محاذاة النص</label>
                            <div className="flex gap-0.5">
                              {[
                                { value: 'right', label: 'يمين' },
                                { value: 'center', label: 'وسط' },
                                { value: 'left', label: 'يسار' },
                              ].map(a => (
                                <button
                                  key={a.value}
                                  onClick={() => setAddConfig(prev => ({ ...prev, textAlign: a.value }))}
                                  className={`editor-control px-2 py-0.5 rounded text-[10px] flex-1 ${
                                    addConfig.textAlign === a.value
                                      ? 'bg-amber-500/20 text-amber-400'
                                      : 'bg-gray-800 text-gray-500'
                                  }`}
                                >
                                  {a.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="mt-1.5">
                            <label className="text-[10px] text-gray-500 block mb-0.5">العرض</label>
                            <div className="flex gap-0.5">
                              {[
                                { value: '', label: 'تلقائي' },
                                { value: '100%', label: 'كامل' },
                                { value: '50%', label: 'نصف' },
                                { value: 'fit-content', label: 'حسب المحتوى' },
                              ].map(w => (
                                <button
                                  key={w.value}
                                  onClick={() => setAddConfig(prev => ({ ...prev, width: w.value }))}
                                  className={`editor-control px-1 py-0.5 rounded text-[9px] flex-1 ${
                                    addConfig.width === w.value
                                      ? 'bg-amber-500/20 text-amber-400'
                                      : 'bg-gray-800 text-gray-500'
                                  }`}
                                >
                                  {w.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                        )}

                        <div className="pt-1 border-t border-gray-800">
                          <label className="text-[10px] text-gray-500 block mb-1">موضع الإضافة</label>
                          <div className="flex gap-1">
                            {[
                              { value: 'append' as const, label: 'في النهاية' },
                              { value: 'prepend' as const, label: 'في البداية' },
                              { value: 'after' as const, label: 'بعد العنصر' },
                              { value: 'before' as const, label: 'قبل العنصر' },
                            ].map(p => (
                              <button
                                key={p.value}
                                onClick={() => setAddConfig(prev => ({ ...prev, position: p.value }))}
                                className={`editor-control px-2 py-1 rounded text-[10px] flex-1 ${
                                  addConfig.position === p.value
                                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/50'
                                    : 'bg-gray-800 text-gray-400 border border-transparent'
                                }`}
                              >
                                {p.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <button
                          onClick={addNewElement}
                          className="editor-control w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-sm bg-green-600 text-white font-bold hover:bg-green-500 transition-all"
                        >
                          <Plus className="h-4 w-4" />
                          إضافة
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {injectedElements.length > 0 && (
                  <div className="pt-2 border-t border-gray-800">
                    <label className="text-xs text-amber-500 font-medium mb-1.5 flex items-center gap-1">
                      <Layers className="h-3 w-3" />
                      العناصر المضافة ({injectedElements.length})
                    </label>
                    <div className="space-y-1 max-h-32 overflow-y-auto">
                      {injectedElements.map(item => {
                        const typeInfo = ELEMENT_TYPES.find(t => t.type === item.type);
                        return (
                          <div key={item.id} className="flex items-center justify-between bg-gray-800 rounded-lg px-2 py-1.5">
                            <div className="flex items-center gap-1.5 text-xs text-gray-300 truncate flex-1">
                              <span className="text-amber-500">{typeInfo?.label || item.type}</span>
                              <span className="text-gray-500 truncate text-[10px]">{item.content?.substring(0, 20) || '—'}</span>
                            </div>
                            <button
                              onClick={() => removeInjectedElement(item.id)}
                              className="editor-control text-red-400 hover:text-red-300 p-1 rounded hover:bg-red-500/10"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-gray-800">
                  <p className="text-[10px] text-gray-600 font-mono truncate" dir="ltr" title={selectedElement.path}>
                    {selectedElement.tagName} • {selectedElement.path.split(' > ').slice(-2).join(' > ')}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}