import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import logoAlmuhasebAlaathim from '@assets/logo.png';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState('');
  const { login } = useAuth();

  const loginMutation = useMutation({
    mutationFn: async (data: { username: string; password: string }) => {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'فشل في تسجيل الدخول');
      }
      
      return response.json();
    },
    onSuccess: (userData) => {
      setMessage('تم تسجيل الدخول بنجاح! جاري التحويل...');
      login(userData);
    },
    onError: (error: Error) => {
      setMessage(`خطأ: ${error.message}`);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setMessage('يرجى إدخال اسم المستخدم وكلمة المرور');
      return;
    }
    setMessage('');
    loginMutation.mutate({ username: username.trim(), password: password.trim() });
  };

  const containerStyle: React.CSSProperties = {
    minHeight: '100vh',
    background: '#faf5eb',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '20px',
    fontFamily: 'Cairo, Arial, sans-serif',
    direction: 'rtl',
  };

  const logoContainerStyle: React.CSSProperties = {
    textAlign: 'center',
    marginBottom: '30px',
  };

  const logoWrapperStyle: React.CSSProperties = {
    position: 'relative',
    display: 'inline-block',
    marginBottom: '20px',
  };

  const logoFrameStyle: React.CSSProperties = {
    position: 'absolute',
    inset: '-12px',
    border: '3px solid #d97706',
    borderRadius: '20px',
    transform: 'rotate(45deg)',
    opacity: 0.7,
  };

  const logoBoxStyle: React.CSSProperties = {
    position: 'relative',
    background: '#000',
    borderRadius: '16px',
    padding: '15px',
    width: '80px',
    height: '80px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  };

  const titleStyle: React.CSSProperties = {
    fontSize: '32px',
    fontWeight: 'bold',
    color: '#1f2937',
    marginBottom: '8px',
    margin: '0 0 8px 0',
  };

  const subtitleStyle: React.CSSProperties = {
    color: '#6b7280',
    fontSize: '16px',
    margin: 0,
  };

  const cardStyle: React.CSSProperties = {
    width: '100%',
    maxWidth: '420px',
    background: 'white',
    borderRadius: '16px',
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.15)',
    padding: '35px 30px',
  };

  const formHeaderStyle: React.CSSProperties = {
    textAlign: 'center',
    marginBottom: '25px',
    paddingBottom: '15px',
    borderBottom: '1px solid #e5e7eb',
  };

  const formTitleStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    fontSize: '18px',
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: '5px',
  };

  const formDescStyle: React.CSSProperties = {
    color: '#6b7280',
    fontSize: '13px',
    margin: 0,
  };

  const inputGroupStyle: React.CSSProperties = {
    marginBottom: '20px',
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    marginBottom: '8px',
    fontWeight: '500',
    color: '#374151',
    fontSize: '14px',
    textAlign: 'right',
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '12px 15px',
    border: '2px solid #e5e7eb',
    borderRadius: '8px',
    fontSize: '15px',
    boxSizing: 'border-box',
    transition: 'border-color 0.2s',
    outline: 'none',
    textAlign: 'right',
  };

  const passwordContainerStyle: React.CSSProperties = {
    position: 'relative',
  };

  const eyeButtonStyle: React.CSSProperties = {
    position: 'absolute',
    left: '10px',
    top: '50%',
    transform: 'translateY(-50%)',
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    color: '#9ca3af',
    padding: '5px',
  };

  const buttonStyle: React.CSSProperties = {
    width: '100%',
    padding: '14px',
    background: 'linear-gradient(90deg, #d97706, #ca8a04)',
    color: 'white',
    border: 'none',
    borderRadius: '8px',
    fontSize: '16px',
    fontWeight: '600',
    cursor: loginMutation.isPending ? 'not-allowed' : 'pointer',
    opacity: loginMutation.isPending ? 0.7 : 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    marginTop: '10px',
  };

  const messageStyle: React.CSSProperties = {
    padding: '12px',
    marginBottom: '15px',
    borderRadius: '8px',
    fontSize: '14px',
    textAlign: 'center',
    background: message.includes('بنجاح') ? '#d1fae5' : '#fef2f2',
    color: message.includes('بنجاح') ? '#065f46' : '#991b1b',
  };

  const footerStyle: React.CSSProperties = {
    textAlign: 'center',
    marginTop: '25px',
    fontSize: '13px',
    color: '#6b7280',
  };

  return (
    <div style={containerStyle}>
      {/* الشعار والعنوان خارج الكارت */}
      <div style={logoContainerStyle}>
        <div style={logoWrapperStyle}>
          <div style={logoFrameStyle}></div>
          <div style={logoBoxStyle}>
            <img 
              src={logoAlmuhasebAlaathim} 
              alt="المحاسب الأعظم"
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
          </div>
        </div>
        <h1 style={titleStyle}>المحاسب الأعظم</h1>
        <p style={subtitleStyle}>نظام محاسبي متكامل للشركات</p>
      </div>

      {/* كارت النموذج */}
      <div style={cardStyle}>
        <div style={formHeaderStyle}>
          <div style={formTitleStyle}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#d97706" strokeWidth="2">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
            تسجيل الدخول
          </div>
          <p style={formDescStyle}>أدخل بيانات حسابك للدخول إلى النظام</p>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={inputGroupStyle}>
            <label style={labelStyle}>اسم المستخدم</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              disabled={loginMutation.isPending}
              style={inputStyle}
              placeholder="أدخل اسم المستخدم"
              data-testid="input-username"
              onFocus={(e) => e.target.style.borderColor = '#d97706'}
              onBlur={(e) => e.target.style.borderColor = '#e5e7eb'}
            />
          </div>

          <div style={inputGroupStyle}>
            <label style={labelStyle}>كلمة المرور</label>
            <div style={passwordContainerStyle}>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loginMutation.isPending}
                style={{ ...inputStyle, paddingLeft: '45px' }}
                placeholder="أدخل كلمة المرور"
                data-testid="input-password"
                onFocus={(e) => e.target.style.borderColor = '#d97706'}
                onBlur={(e) => e.target.style.borderColor = '#e5e7eb'}
              />
              <button
                type="button"
                style={eyeButtonStyle}
                onClick={() => setShowPassword(!showPassword)}
                data-testid="button-toggle-password"
              >
                {showPassword ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
                    <line x1="1" y1="1" x2="23" y2="23"/>
                  </svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                    <circle cx="12" cy="12" r="3"/>
                  </svg>
                )}
              </button>
            </div>
          </div>

          {message && <div style={messageStyle}>{message}</div>}

          <button type="submit" style={buttonStyle} disabled={loginMutation.isPending} data-testid="button-login">
            {loginMutation.isPending ? (
              <>
                <span style={{ 
                  width: '18px', 
                  height: '18px', 
                  border: '2px solid white', 
                  borderTopColor: 'transparent', 
                  borderRadius: '50%', 
                  animation: 'spin 1s linear infinite',
                  display: 'inline-block'
                }}></span>
                جاري تسجيل الدخول...
              </>
            ) : (
              <>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/>
                  <polyline points="10 17 15 12 10 7"/>
                  <line x1="15" y1="12" x2="3" y2="12"/>
                </svg>
                تسجيل الدخول
              </>
            )}
          </button>
        </form>
      </div>

      {/* Footer خارج الكارت */}
      <div style={footerStyle}>
        <p>© 2025 المحاسب الأعظم. جميع الحقوق محفوظة.</p>
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
