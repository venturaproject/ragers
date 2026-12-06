import { Check, ShieldCheck, Sparkles } from 'lucide-react'
import { DocumentTitle } from '@/components/document-title'
import { UserAuthForm } from './components/user-auth-form'
import { useI18n } from '@/i18n/context'
import { APP_NAME } from '@/config/env'

export default function SignIn2({ status }: { status?: string; canResetPassword?: boolean }) {
  const { t } = useI18n()
  return (
    <>
      <DocumentTitle title={t('login')} />
      <main className="min-h-svh bg-white text-slate-950 lg:grid lg:grid-cols-2">
        <section className="relative hidden min-h-svh flex-col overflow-hidden bg-[#080b1e] px-8 py-9 text-white lg:flex xl:px-16">
          <div className="pointer-events-none absolute -bottom-48 -right-36 h-[34rem] w-[34rem] rounded-full border border-white/10 shadow-[0_0_0_48px_rgba(255,255,255,0.025),0_0_0_96px_rgba(255,255,255,0.02)]" />
          <div className="pointer-events-none absolute right-[-7rem] top-[18%] h-[30rem] w-[30rem] rounded-full border border-white/5" />
          <div className="relative z-10 flex min-h-[calc(100svh-4.5rem)] flex-col">
            <div className="flex items-center gap-2 self-start">
              <img src="/ragers-network-mark.svg" className="h-9 w-9" alt="" />
              <span className="text-2xl font-extrabold tracking-tight text-white">ragers</span>
            </div>
            <div className="relative z-10 my-auto grid max-w-[460px] justify-items-start gap-5 py-12">
              <h1 className="text-4xl font-semibold leading-tight tracking-tight xl:text-[52px]">
                {t('login_brand_title')}
                <span className="mt-2 block text-sky-300">{t('login_brand_subtitle')}</span>
              </h1>
              <p className="max-w-[365px] text-sm leading-7 text-slate-300">
                {t('login_brand_description')}
              </p>
              <div className="mt-1 grid gap-3 text-xs text-slate-300">
                <span className="flex items-center gap-2">
                  <Check size={15} className="text-cyan-300" />
                  {t('login_feature_ingest')}
                </span>
                <span className="flex items-center gap-2">
                  <Sparkles size={15} className="text-cyan-300" />
                  {t('login_feature_citations')}
                </span>
                <span className="flex items-center gap-2">
                  <ShieldCheck size={15} className="text-cyan-300" />
                  {t('login_feature_isolation')}
                </span>
              </div>
            </div>
            <footer className="relative z-10 text-[11px] text-slate-400">
              {APP_NAME} © {new Date().getFullYear()}
            </footer>
          </div>
        </section>
        <section className="grid min-h-svh place-items-center px-7 py-9 sm:px-12">
          <div className="grid w-full max-w-[390px] gap-6">
            <div className="mb-1 flex items-center gap-2 lg:hidden">
              <img src="/ragers-network-mark.svg" className="h-8 w-8" alt="" />
              <span className="text-xl font-extrabold tracking-tight text-slate-900">ragers</span>
            </div>
            <div className="grid gap-2">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">
                {t('admin_login_eyebrow')}
              </p>
              <h1 className="text-[29px] font-bold tracking-tight text-slate-900">{t('login')}</h1>
              <p className="text-[13px] leading-6 text-slate-500">
                {t('enter_email_and_password_below')} <br />
                {t('to_log_into_your_account')}
              </p>
            </div>
            <UserAuthForm canResetPassword={false} status={status} />
          </div>
        </section>
      </main>
    </>
  )
}
