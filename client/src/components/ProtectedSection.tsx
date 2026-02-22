import { useQuery } from '@tanstack/react-query';
import { Lock, Phone, MessageCircle, ShieldOff } from 'lucide-react';
import logoImg from '@assets/logo.png';

interface ProtectedSectionProps {
  branchId: string | number;
  section?: string;
  sections?: string[];
  children: React.ReactNode;
}

interface BranchPermission {
  id: number;
  branch_id: number;
  section_id: string;
  is_enabled: boolean;
}

export default function ProtectedSection({ branchId, section, sections, children }: ProtectedSectionProps) {
  const isDirectBranchRoute = window.location.pathname.startsWith('/direct-branch/');
  const isDirectBranchStorage = localStorage.getItem('directBranchAccess') === 'true';
  const isDirectBranchAccess = isDirectBranchRoute || isDirectBranchStorage;
  const isMainSystemRoute = window.location.pathname.startsWith('/standalone-branch/');

  const shouldEnforcePermissions = isDirectBranchAccess && !isMainSystemRoute;

  const { data: permissions = [], isLoading } = useQuery<BranchPermission[]>({
    queryKey: [`/api/branches/${branchId}/permissions`],
    enabled: shouldEnforcePermissions,
  });

  if (!shouldEnforcePermissions) {
    return <>{children}</>;
  }

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center" dir="rtl">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-gray-300 border-t-amber-500 mx-auto mb-3"></div>
          <p className="text-gray-400 text-sm">جاري التحميل...</p>
        </div>
      </div>
    );
  }

  const sectionsToCheck = sections || (section ? [section] : []);
  
  let isEnabled = true;
  for (const sectionId of sectionsToCheck) {
    const permission = permissions.find(p => p.section_id === sectionId);
    if (permission && permission.is_enabled === false) {
      isEnabled = false;
      break;
    }
  }

  if (!isEnabled) {
    return (
      <div className="min-h-[calc(100vh-64px)] w-full flex items-center justify-center bg-gray-950 relative overflow-hidden" dir="rtl">
        <style>{`
          @keyframes heartbeat {
            0%, 100% { transform: scale(1); }
            10% { transform: scale(1.15); }
            20% { transform: scale(0.97); }
            30% { transform: scale(1.08); }
            40% { transform: scale(1); }
          }

          @keyframes ripple1 { 0% { width:130px; height:130px; opacity:0.6; } 100% { width:100vmax; height:100vmax; opacity:0; } }
          @keyframes ripple2 { 0% { width:130px; height:130px; opacity:0.45; } 100% { width:120vmax; height:120vmax; opacity:0; } }
          @keyframes ripple3 { 0% { width:130px; height:130px; opacity:0.35; } 100% { width:140vmax; height:140vmax; opacity:0; } }
          @keyframes ripple4 { 0% { width:130px; height:130px; opacity:0.25; } 100% { width:160vmax; height:160vmax; opacity:0; } }
          @keyframes ripple5 { 0% { width:130px; height:130px; opacity:0.2; } 100% { width:180vmax; height:180vmax; opacity:0; } }

          @keyframes ray1  { 0%{ transform:rotate(0deg)   translateY(0) scaleY(0); opacity:0; } 10%{ opacity:1; scaleY:1; } 100%{ transform:rotate(0deg)   translateY(-100vh) scaleY(2); opacity:0; } }
          @keyframes ray2  { 0%{ transform:rotate(30deg)  translateY(0) scaleY(0); opacity:0; } 10%{ opacity:1; } 100%{ transform:rotate(30deg)  translateY(-100vh) scaleY(2); opacity:0; } }
          @keyframes ray3  { 0%{ transform:rotate(60deg)  translateY(0) scaleY(0); opacity:0; } 10%{ opacity:1; } 100%{ transform:rotate(60deg)  translateY(-100vh) scaleY(2); opacity:0; } }
          @keyframes ray4  { 0%{ transform:rotate(90deg)  translateY(0) scaleY(0); opacity:0; } 10%{ opacity:1; } 100%{ transform:rotate(90deg)  translateY(-100vh) scaleY(2); opacity:0; } }
          @keyframes ray5  { 0%{ transform:rotate(120deg) translateY(0) scaleY(0); opacity:0; } 10%{ opacity:1; } 100%{ transform:rotate(120deg) translateY(-100vh) scaleY(2); opacity:0; } }
          @keyframes ray6  { 0%{ transform:rotate(150deg) translateY(0) scaleY(0); opacity:0; } 10%{ opacity:1; } 100%{ transform:rotate(150deg) translateY(-100vh) scaleY(2); opacity:0; } }
          @keyframes ray7  { 0%{ transform:rotate(180deg) translateY(0) scaleY(0); opacity:0; } 10%{ opacity:1; } 100%{ transform:rotate(180deg) translateY(-100vh) scaleY(2); opacity:0; } }
          @keyframes ray8  { 0%{ transform:rotate(210deg) translateY(0) scaleY(0); opacity:0; } 10%{ opacity:1; } 100%{ transform:rotate(210deg) translateY(-100vh) scaleY(2); opacity:0; } }
          @keyframes ray9  { 0%{ transform:rotate(240deg) translateY(0) scaleY(0); opacity:0; } 10%{ opacity:1; } 100%{ transform:rotate(240deg) translateY(-100vh) scaleY(2); opacity:0; } }
          @keyframes ray10 { 0%{ transform:rotate(270deg) translateY(0) scaleY(0); opacity:0; } 10%{ opacity:1; } 100%{ transform:rotate(270deg) translateY(-100vh) scaleY(2); opacity:0; } }
          @keyframes ray11 { 0%{ transform:rotate(300deg) translateY(0) scaleY(0); opacity:0; } 10%{ opacity:1; } 100%{ transform:rotate(300deg) translateY(-100vh) scaleY(2); opacity:0; } }
          @keyframes ray12 { 0%{ transform:rotate(330deg) translateY(0) scaleY(0); opacity:0; } 10%{ opacity:1; } 100%{ transform:rotate(330deg) translateY(-100vh) scaleY(2); opacity:0; } }

          @keyframes spark1  { 0%{ transform:translate(0,0) scale(1); opacity:1; } 100%{ transform:translate(-45vw,-40vh) scale(0); opacity:0; } }
          @keyframes spark2  { 0%{ transform:translate(0,0) scale(1); opacity:1; } 100%{ transform:translate(45vw,-35vh) scale(0); opacity:0; } }
          @keyframes spark3  { 0%{ transform:translate(0,0) scale(1); opacity:1; } 100%{ transform:translate(-40vw,35vh) scale(0); opacity:0; } }
          @keyframes spark4  { 0%{ transform:translate(0,0) scale(1); opacity:1; } 100%{ transform:translate(42vw,38vh) scale(0); opacity:0; } }
          @keyframes spark5  { 0%{ transform:translate(0,0) scale(1); opacity:0.9; } 100%{ transform:translate(-20vw,-48vh) scale(0); opacity:0; } }
          @keyframes spark6  { 0%{ transform:translate(0,0) scale(1); opacity:0.9; } 100%{ transform:translate(25vw,45vh) scale(0); opacity:0; } }
          @keyframes spark7  { 0%{ transform:translate(0,0) scale(1); opacity:0.8; } 100%{ transform:translate(-48vw,10vh) scale(0); opacity:0; } }
          @keyframes spark8  { 0%{ transform:translate(0,0) scale(1); opacity:0.8; } 100%{ transform:translate(48vw,-10vh) scale(0); opacity:0; } }
          @keyframes spark9  { 0%{ transform:translate(0,0) scale(1); opacity:0.7; } 100%{ transform:translate(5vw,-50vh) scale(0); opacity:0; } }
          @keyframes spark10 { 0%{ transform:translate(0,0) scale(1); opacity:0.7; } 100%{ transform:translate(-10vw,50vh) scale(0); opacity:0; } }
          @keyframes spark11 { 0%{ transform:translate(0,0) scale(1); opacity:0.8; } 100%{ transform:translate(35vw,-45vh) scale(0); opacity:0; } }
          @keyframes spark12 { 0%{ transform:translate(0,0) scale(1); opacity:0.8; } 100%{ transform:translate(-35vw,-20vh) scale(0); opacity:0; } }
          @keyframes spark13 { 0%{ transform:translate(0,0) scale(1); opacity:0.7; } 100%{ transform:translate(15vw,48vh) scale(0); opacity:0; } }
          @keyframes spark14 { 0%{ transform:translate(0,0) scale(1); opacity:0.6; } 100%{ transform:translate(-30vw,40vh) scale(0); opacity:0; } }
          @keyframes spark15 { 0%{ transform:translate(0,0) scale(1); opacity:0.6; } 100%{ transform:translate(40vw,20vh) scale(0); opacity:0; } }
          @keyframes spark16 { 0%{ transform:translate(0,0) scale(1); opacity:0.5; } 100%{ transform:translate(-15vw,-35vh) scale(0); opacity:0; } }

          @keyframes holoSweep {
            0% { transform: translateX(-100%) rotate(-15deg); }
            100% { transform: translateX(200vw) rotate(-15deg); }
          }
          @keyframes ringR { 0%{transform:rotate(0deg)} 100%{transform:rotate(360deg)} }
          @keyframes ringRR { 0%{transform:rotate(360deg)} 100%{transform:rotate(0deg)} }
          @keyframes glowPulse {
            0%,100% { box-shadow: 0 0 30px rgba(245,158,11,0.2), 0 0 60px rgba(245,158,11,0.1); }
            50% { box-shadow: 0 0 60px rgba(245,158,11,0.45), 0 0 120px rgba(245,158,11,0.2), 0 0 200px rgba(245,158,11,0.08); }
          }
          @keyframes bgBreath {
            0%,100% { opacity:0.02; }
            50% { opacity:0.06; }
          }

          .lock-heartbeat { animation: heartbeat 2s ease-in-out infinite; }
          .lock-rip1 { animation: ripple1 2s ease-out infinite; border-style:solid; border-width:1.5px; }
          .lock-rip2 { animation: ripple2 2s ease-out infinite 0.3s; border-style:solid; border-width:1.2px; }
          .lock-rip3 { animation: ripple3 2s ease-out infinite 0.6s; border-style:solid; border-width:1px; }
          .lock-rip4 { animation: ripple4 2s ease-out infinite 0.9s; border-style:solid; border-width:0.8px; }
          .lock-rip5 { animation: ripple5 2s ease-out infinite 1.2s; border-style:solid; border-width:0.5px; }

          .lock-ray1  { animation: ray1  2s ease-out infinite; }
          .lock-ray2  { animation: ray2  2s ease-out infinite 0.08s; }
          .lock-ray3  { animation: ray3  2s ease-out infinite 0.16s; }
          .lock-ray4  { animation: ray4  2s ease-out infinite 0.24s; }
          .lock-ray5  { animation: ray5  2s ease-out infinite 0.32s; }
          .lock-ray6  { animation: ray6  2s ease-out infinite 0.4s; }
          .lock-ray7  { animation: ray7  2s ease-out infinite 0.48s; }
          .lock-ray8  { animation: ray8  2s ease-out infinite 0.56s; }
          .lock-ray9  { animation: ray9  2s ease-out infinite 0.64s; }
          .lock-ray10 { animation: ray10 2s ease-out infinite 0.72s; }
          .lock-ray11 { animation: ray11 2s ease-out infinite 0.8s; }
          .lock-ray12 { animation: ray12 2s ease-out infinite 0.88s; }

          .lock-sp1  { animation: spark1  2s ease-out infinite 0.05s; }
          .lock-sp2  { animation: spark2  2s ease-out infinite 0.15s; }
          .lock-sp3  { animation: spark3  2s ease-out infinite 0.25s; }
          .lock-sp4  { animation: spark4  2s ease-out infinite 0.1s; }
          .lock-sp5  { animation: spark5  2s ease-out infinite 0.2s; }
          .lock-sp6  { animation: spark6  2s ease-out infinite 0.35s; }
          .lock-sp7  { animation: spark7  2s ease-out infinite 0.4s; }
          .lock-sp8  { animation: spark8  2s ease-out infinite 0.18s; }
          .lock-sp9  { animation: spark9  2s ease-out infinite 0.28s; }
          .lock-sp10 { animation: spark10 2s ease-out infinite 0.45s; }
          .lock-sp11 { animation: spark11 2s ease-out infinite 0.12s; }
          .lock-sp12 { animation: spark12 2s ease-out infinite 0.3s; }
          .lock-sp13 { animation: spark13 2s ease-out infinite 0.5s; }
          .lock-sp14 { animation: spark14 2s ease-out infinite 0.38s; }
          .lock-sp15 { animation: spark15 2s ease-out infinite 0.22s; }
          .lock-sp16 { animation: spark16 2s ease-out infinite 0.42s; }

          .lock-ring1 { animation: ringR 10s linear infinite; }
          .lock-ring2 { animation: ringRR 15s linear infinite; }
          .lock-glow { animation: glowPulse 2s ease-in-out infinite; }
          .lock-bg-breath { animation: bgBreath 2s ease-in-out infinite; }
          .lock-holo-sweep {
            animation: holoSweep 4s linear infinite;
            background: linear-gradient(90deg, transparent, rgba(245,158,11,0.06) 40%, rgba(245,158,11,0.12) 50%, rgba(245,158,11,0.06) 60%, transparent);
            width: 60%;
            height: 200%;
          }
        `}</style>

        <div className="lock-bg-breath absolute inset-0 bg-gradient-to-br from-amber-500/5 via-transparent to-amber-600/5"></div>
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="lock-holo-sweep absolute top-1/2 left-0 -translate-y-1/2"></div>
        </div>

        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="lock-rip1 absolute rounded-full border-amber-500/50"></div>
          <div className="lock-rip2 absolute rounded-full border-amber-400/35"></div>
          <div className="lock-rip3 absolute rounded-full border-amber-300/25"></div>
          <div className="lock-rip4 absolute rounded-full border-amber-400/18"></div>
          <div className="lock-rip5 absolute rounded-full border-amber-300/10"></div>
        </div>

        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="lock-ray1  absolute w-0.5 h-[50vh] bg-gradient-to-t from-amber-400/70 via-amber-300/30 to-transparent origin-bottom rounded-full"></div>
          <div className="lock-ray2  absolute w-0.5 h-[45vh] bg-gradient-to-t from-amber-500/60 via-amber-400/25 to-transparent origin-bottom rounded-full"></div>
          <div className="lock-ray3  absolute w-px  h-[55vh] bg-gradient-to-t from-yellow-400/50 via-amber-300/20 to-transparent origin-bottom rounded-full"></div>
          <div className="lock-ray4  absolute w-0.5 h-[48vh] bg-gradient-to-t from-amber-400/55 via-amber-200/20 to-transparent origin-bottom rounded-full"></div>
          <div className="lock-ray5  absolute w-px  h-[52vh] bg-gradient-to-t from-amber-300/45 via-yellow-300/18 to-transparent origin-bottom rounded-full"></div>
          <div className="lock-ray6  absolute w-0.5 h-[46vh] bg-gradient-to-t from-amber-500/50 via-amber-300/22 to-transparent origin-bottom rounded-full"></div>
          <div className="lock-ray7  absolute w-px  h-[50vh] bg-gradient-to-t from-yellow-400/55 via-amber-400/20 to-transparent origin-bottom rounded-full"></div>
          <div className="lock-ray8  absolute w-0.5 h-[44vh] bg-gradient-to-t from-amber-400/45 via-amber-200/18 to-transparent origin-bottom rounded-full"></div>
          <div className="lock-ray9  absolute w-px  h-[53vh] bg-gradient-to-t from-amber-300/50 via-yellow-400/20 to-transparent origin-bottom rounded-full"></div>
          <div className="lock-ray10 absolute w-0.5 h-[47vh] bg-gradient-to-t from-amber-500/40 via-amber-300/15 to-transparent origin-bottom rounded-full"></div>
          <div className="lock-ray11 absolute w-px  h-[51vh] bg-gradient-to-t from-yellow-400/45 via-amber-200/18 to-transparent origin-bottom rounded-full"></div>
          <div className="lock-ray12 absolute w-0.5 h-[49vh] bg-gradient-to-t from-amber-400/50 via-amber-300/20 to-transparent origin-bottom rounded-full"></div>
        </div>

        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="lock-sp1  absolute w-1.5 h-1.5 bg-amber-400 rounded-full shadow-lg shadow-amber-400/80"></div>
          <div className="lock-sp2  absolute w-2   h-2   bg-amber-300 rounded-full shadow-lg shadow-amber-300/80"></div>
          <div className="lock-sp3  absolute w-1   h-1   bg-yellow-400 rounded-full shadow-lg shadow-yellow-400/70"></div>
          <div className="lock-sp4  absolute w-1.5 h-1.5 bg-amber-500 rounded-full shadow-lg shadow-amber-500/80"></div>
          <div className="lock-sp5  absolute w-1   h-1   bg-amber-300 rounded-full shadow-lg shadow-amber-300/60"></div>
          <div className="lock-sp6  absolute w-2   h-2   bg-yellow-300 rounded-full shadow-lg shadow-yellow-300/70"></div>
          <div className="lock-sp7  absolute w-1   h-1   bg-amber-400 rounded-full shadow-lg shadow-amber-400/60"></div>
          <div className="lock-sp8  absolute w-1.5 h-1.5 bg-amber-300 rounded-full shadow-lg shadow-amber-300/70"></div>
          <div className="lock-sp9  absolute w-1   h-1   bg-yellow-400 rounded-full shadow-lg shadow-yellow-400/60"></div>
          <div className="lock-sp10 absolute w-1.5 h-1.5 bg-amber-500 rounded-full shadow-lg shadow-amber-500/60"></div>
          <div className="lock-sp11 absolute w-2   h-2   bg-amber-400 rounded-full shadow-lg shadow-amber-400/70"></div>
          <div className="lock-sp12 absolute w-1   h-1   bg-yellow-400 rounded-full shadow-lg shadow-yellow-400/60"></div>
          <div className="lock-sp13 absolute w-1.5 h-1.5 bg-amber-300 rounded-full shadow-lg shadow-amber-300/60"></div>
          <div className="lock-sp14 absolute w-1   h-1   bg-amber-500 rounded-full shadow-lg shadow-amber-500/50"></div>
          <div className="lock-sp15 absolute w-2   h-2   bg-amber-400 rounded-full shadow-lg shadow-amber-400/50"></div>
          <div className="lock-sp16 absolute w-1   h-1   bg-yellow-300 rounded-full shadow-lg shadow-yellow-300/50"></div>
        </div>

        <div className="relative z-10 flex flex-col items-center gap-6 max-w-md px-6">

          <div className="relative flex justify-center items-center" style={{ height: '240px' }}>
            <div className="lock-ring1 absolute w-52 h-52 rounded-full" style={{
              border: '1.5px solid transparent',
              backgroundImage: 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0)), linear-gradient(90deg, rgba(245,158,11,0.6), transparent 25%, transparent 75%, rgba(245,158,11,0.6))',
              backgroundOrigin: 'border-box',
              backgroundClip: 'padding-box, border-box'
            }}></div>
            <div className="lock-ring2 absolute w-64 h-64 rounded-full" style={{
              border: '1px solid transparent',
              backgroundImage: 'linear-gradient(rgba(0,0,0,0), rgba(0,0,0,0)), linear-gradient(180deg, rgba(245,158,11,0.35), transparent 25%, transparent 75%, rgba(245,158,11,0.35))',
              backgroundOrigin: 'border-box',
              backgroundClip: 'padding-box, border-box'
            }}></div>

            <div className="lock-heartbeat relative z-20">
              <div className="lock-glow relative w-36 h-36 bg-gradient-to-br from-gray-900 via-gray-800 to-black rounded-full flex items-center justify-center border-2 border-amber-500/70">
                <div className="absolute inset-0 rounded-full bg-gradient-to-t from-amber-500/20 to-transparent"></div>
                <div className="absolute inset-0 rounded-full bg-gradient-to-br from-amber-400/8 via-transparent to-amber-600/12"></div>
                <img 
                  src={logoImg} 
                  alt="المحاسب الأعظم" 
                  className="object-contain relative z-10 drop-shadow-lg" 
                  style={{ width: '80px', height: '80px' }}
                />
                <div className="absolute -bottom-2 -left-2 bg-gradient-to-br from-amber-400 to-amber-600 rounded-full p-2.5 shadow-lg shadow-amber-500/50 border-2 border-gray-900">
                  <Lock className="h-4.5 w-4.5 text-white" style={{ width: '18px', height: '18px' }} />
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-5 w-full">
            <div className="space-y-2 text-center">
              <div className="inline-flex items-center gap-2 bg-amber-500/10 border border-amber-500/20 px-4 py-1.5 rounded-full mb-2">
                <ShieldOff className="h-4 w-4 text-amber-400" />
                <span className="text-amber-400 text-xs font-semibold">محمي بواسطة المحاسب الأعظم</span>
              </div>
              <h2 className="text-3xl font-bold text-white">
                القسم مغلق
              </h2>
              <p className="text-gray-400 text-sm leading-relaxed">
                تم تعطيل هذا القسم من إعدادات صلاحيات الفرع
              </p>
            </div>

            <div className="bg-white/[0.04] backdrop-blur-md rounded-xl p-5 border border-amber-500/15 text-right space-y-3 relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-r from-amber-500/[0.03] via-transparent to-amber-500/[0.03]"></div>
              <p className="text-amber-400 font-semibold text-sm relative z-10">كيف يمكنك إعادة التفعيل؟</p>
              <div className="space-y-2.5 relative z-10">
                <div className="flex items-start gap-3">
                  <div className="bg-amber-500/15 p-1.5 rounded-lg mt-0.5 shrink-0 border border-amber-500/20">
                    <Phone className="h-3.5 w-3.5 text-amber-400" />
                  </div>
                  <p className="text-gray-300 text-xs leading-relaxed">
                    تواصل مع مالك النظام أو المحاسب المسؤول لطلب تفعيل هذا القسم
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <div className="bg-amber-500/15 p-1.5 rounded-lg mt-0.5 shrink-0 border border-amber-500/20">
                    <MessageCircle className="h-3.5 w-3.5 text-amber-400" />
                  </div>
                  <p className="text-gray-300 text-xs leading-relaxed">
                    يمكن للمسؤول تفعيله من إعدادات الصلاحيات في لوحة التحكم الرئيسية
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 justify-center">
              <div className="h-px flex-1 bg-gradient-to-r from-transparent via-amber-400/25 to-transparent"></div>
              <span className="text-xs text-amber-500/80 font-semibold tracking-wide">المحاسب الأعظم</span>
              <div className="h-px flex-1 bg-gradient-to-r from-transparent via-amber-400/25 to-transparent"></div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
