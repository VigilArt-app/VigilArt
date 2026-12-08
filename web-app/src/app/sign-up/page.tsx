"use client"

import Link from "next/link"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "../../components/ui/button"
import { Input } from "../../components/ui/input"
import { Label } from "../../components/ui/label"
import { authenticatedFetch } from "@/src/utils/auth/authenticatedFetch"
import { Trans, useTranslation } from "react-i18next"
import { TERMS_VERSION, PRIVACY_VERSION, MIN_PASSWORD_LENGTH } from "@vigilart/shared/constants"

const SignUpPage = () => {
  const [email, setEmail] = useState("")
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { t } = useTranslation()

  const router = useRouter()

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (password !== confirmPassword) {
      setError(t("sign_up_page.passwords_do_not_match"))
      return
    }
    if (!acceptedTerms) {
      setError(t("sign_up_page.consent_required"))
      return
    }
    setIsLoading(true)
    try {
      const res = await authenticatedFetch(`/auth/signup`, {
        method: "POST",
        body: JSON.stringify({ email, password, acceptedTerms, termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION })
      }, true);
      if (res.status === 403) throw new Error(t("sign_up_page.sign_up_disabled"))
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        const message = data?.message || t("sign_up_page.sign_up_failed")
        throw new Error(Array.isArray(message) ? message.join(", ") : message)
      }
      // Log the new user in straight away: sending them back to the login
      // page made them type the same email and password a second time.
      const loginRes = await authenticatedFetch(`/auth/login`, {
        method: "POST",
        body: JSON.stringify({ email, password })
      }, true);
      router.push(loginRes.ok ? "/dashboard" : "/login")
    } catch (err: any) {
      setError(err.message || t("sign_up_page.error_unexpected"))
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-card">
      <div className="w-full max-w-6xl mx-4 md:mx-6 rounded-lg overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-2">
          <div className="relative flex items-center justify-start px-6 pb-6 pt-20 md:p-12 overflow-hidden bg-card">
            <div className="relative z-10 max-w-xs md:max-w-md">
              <p className="text-3xl md:text-4xl text-foreground">{t("sign_up_page.welcome")}</p>
              <p className="text-2xl md:text-3xl text-foreground">{t("sign_up_page.on")}</p>
              <h1 className="mt-2">
                  <span className="sr-only">VigilArt</span>
                  <img src="/VigilArt_wordmark_black.png" alt="" aria-hidden="true" className="w-full max-w-md dark:hidden" />
                  <img src="/VigilArt_wordmark_white.png" alt="" aria-hidden="true" className="hidden w-full max-w-md dark:block" />
              </h1>
            </div>
          </div>

          <div className="flex min-w-0 items-center justify-center md:p-8 bg-transparent relative z-20">
            <div className="w-full max-w-md rounded-xl p-6 shadow-sm bg-card text-foreground">
                <div className="mb-4 flex items-center gap-3 justify-between">
                    <img src="/VigilArt_logo_black.png" alt="VigilArt logo" className="h-20 w-auto dark:hidden" />
                    <img src="/VigilArt_logo_white.png" alt="VigilArt logo" className="h-20 w-auto hidden dark:block" />
                    <div className="text-l text-muted-foreground">{t("sign_up_page.ready_to_sign_up")}</div>
                </div>

              <form onSubmit={onSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="email" className="mb-2">{t("sign_up_page.email")}</Label>
                  <Input id="email" type="email" autoComplete="email" required placeholder={t("sign_up_page.placeholder_email")} value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>

                <div>
                  <Label htmlFor="password" className="mb-2">{t("sign_up_page.password")}</Label>
                  <Input id="password" type="password" autoComplete="new-password" required placeholder="••••••••" aria-describedby="password-rules" value={password} onChange={(e) => setPassword(e.target.value)} />
                  {/* Shown before submitting: testers only learned the rules from the error message. */}
                  <p id="password-rules" className="mt-2 text-xs text-muted-foreground">{t("sign_up_page.password_rules", { count: MIN_PASSWORD_LENGTH })}</p>
                </div>

                <div>
                  <Label htmlFor="confirm" className="mb-2">{t("sign_up_page.confirm_password")}</Label>
                  <Input id="confirm" type="password" autoComplete="new-password" required placeholder="••••••••" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                </div>

                <div className="flex items-start gap-2">
                  <input id="acceptedTerms" type="checkbox" required checked={acceptedTerms} onChange={(e) => setAcceptedTerms(e.target.checked)} disabled={isLoading} className="mt-1 h-4 w-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2" />
                  <label htmlFor="acceptedTerms" className="text-sm leading-6">
                    <Trans i18nKey="sign_up_page.consent" components={{
                      terms: <Link href="/terms" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2" />,
                      privacy: <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2" />,
                    }} />
                  </label>
                </div>

                {error && (
                  <div className="text-sm text-destructive" role="alert">{error}</div>
                )}
                <div>
                  <Button type="submit" className="w-full" disabled={isLoading}>{isLoading ? t("sign_up_page.signing_up") : t("sign_up_page.sign_up")}</Button>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex-1 h-px bg-muted-foreground/30" />
                  <div className="text-sm text-muted-foreground">{t("sign_up_page.or")}</div>
                  <div className="flex-1 h-px bg-muted-foreground/30" />
                </div>

                  {/* Google Sign-In is currently disabled as it requires additional backend work to be implemented and not in the BTP*/}
                  {/* <div>
                    <Button type="button" className="w-full">
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4 mr-2">
                        <path d="M21.35 11.1H12v2.8h5.35c-.24 1.4-1.02 2.6-2.18 3.4v2.8h3.52C20.6 19.1 22 15.4 22 12c0-.6-.05-1.2-.15-1.9z" />
                        <path d="M12 22c2.7 0 4.95-.9 6.6-2.45l-3.52-2.8c-.98.66-2.25 1.05-3.08 1.05-2.36 0-4.36-1.6-5.08-3.75H3.28v2.35C4.92 19.95 8.24 22 12 22z" />
                        <path d="M6.92 13.05A6.99 6.99 0 0 1 6.6 12c0-.35.05-.7.12-1.05V8.6H3.28A9.98 9.98 0 0 0 2 12c0 1.6.38 3.08 1.05 4.4l3.87-3.35z" />
                        <path d="M12 6.5c1.46 0 2.77.5 3.8 1.48l2.85-2.85C16.94 3.6 14.7 2.5 12 2.5 8.24 2.5 4.92 4.55 3.28 7.55l3.84 2.9C7.64 8.1 9.64 6.5 12 6.5z" />
                      </svg>
                      {t("sign_up_page.sign_up_with_google")}
                    </Button>
                  </div> */}
              </form>

              <div className="mt-4 text-center text-sm">
                {t("sign_up_page.already_have_account")} <Link href="/login" className="text-primary underline underline-offset-2">{t("sign_up_page.sign_in")}</Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SignUpPage;
