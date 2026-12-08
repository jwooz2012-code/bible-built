import React, { useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BookOpen, Mail, Loader2, CheckCircle2 } from "lucide-react";
import AuthLayout from "@/components/AuthLayout";
import PasswordInput from "@/components/auth/PasswordInput";
import SocialSignInButtons from "@/components/auth/SocialSignInButtons";
import { safeReturnTo, withReturnTo } from "@/lib/authReturnTo";
import { cleanEmail, handOff, lastSignIn, loginProblem, rememberSignIn } from "@/lib/signInMemory";

const MESSAGES = {
  wrong: "That email and password don't match.",
  no_account: "There's no account with that email yet.",
  unverified: "You haven't finished creating your account yet.",
  busy: "Too many tries. Wait a minute, then try again.",
  offline: "Can't reach Bible Built. Check your connection and try again.",
  other: "Couldn't log in. Try again in a moment.",
};

export default function Login() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const justReset = searchParams.get("reset") === "done";
  // The email comes from the screen before (e.g. Create account) or this device's last sign-in.
  const [remembered] = useState(() => lastSignIn());
  const [email, setEmail] = useState(() => location.state?.email || remembered.email || "");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState(null);
  const [loading, setLoading] = useState(false);
  const returningEmailUser = !!email && (remembered.method === "email" || !!location.state?.email);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setProblem(null);
    setLoading(true);
    const cleaned = cleanEmail(email);
    if (cleaned !== email) setEmail(cleaned);
    try {
      await base44.auth.loginViaEmailPassword(cleaned, password);
      rememberSignIn({ method: "email", email: cleaned });
      window.location.href = safeReturnTo();
    } catch (err) {
      setProblem(loginProblem(err));
      setLoading(false);
    }
  };

  // Carry what was typed to Create account (the password in memory only).
  const createAccount = () => {
    handOff({ email: cleanEmail(email), password });
    navigate(withReturnTo("/register"), { state: { email: cleanEmail(email) } });
  };
  // Finish a sign-up whose email code was never entered: Create account sends a new code.
  const finishSignUp = () => {
    navigate(withReturnTo("/register"), { state: { email: cleanEmail(email), verify: true } });
  };
  const forgotPassword = (e) => {
    e.preventDefault();
    navigate("/forgot-password", { state: { email: cleanEmail(email) } });
  };

  const linkClass = "text-primary font-medium hover:underline";

  return (
    <AuthLayout
      icon={BookOpen}
      title={remembered.method ? "Welcome back" : "Welcome to Bible Built"}
      subtitle="Log in or create an account to start reading"
      footer={
        <>
          <span className="block mb-3">New here?</span>
          <button
            type="button"
            onClick={createAccount}
            className="flex w-full h-12 items-center justify-center rounded-md border border-border bg-card text-sm font-medium text-foreground shadow-sm hover:bg-accent"
          >
            Create an account
          </button>
        </>
      }
    >
      {justReset && !problem && (
        <div className="mb-4 p-3 rounded-lg bg-primary/10 text-foreground text-sm flex items-start gap-2" role="status">
          <CheckCircle2 className="w-4 h-4 mt-0.5 text-primary shrink-0" aria-hidden="true" />
          <span>Password updated. Log in with your new password.</span>
        </div>
      )}

      <SocialSignInButtons />

      {problem && (
        <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm" role="alert">
          {MESSAGES[problem]}
          <span className="block mt-1.5 text-muted-foreground">
            {problem === "unverified" ? (
              <button type="button" onClick={finishSignUp} className={linkClass}>Send me a new code</button>
            ) : problem === "no_account" ? (
              <button type="button" onClick={createAccount} className={linkClass}>Create an account with this email</button>
            ) : problem === "wrong" ? (
              <>
                <button type="button" onClick={forgotPassword} className={`block ${linkClass}`}>Reset your password</button>
                <button type="button" onClick={createAccount} className={`block mt-1 ${linkClass}`}>New here? Create an account</button>
                <span className="block mt-1">Signed up with Google or Apple? Use those buttons above.</span>
              </>
            ) : null}
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="email">Email</Label>
            {remembered.method === "email" && (
              <span className="text-[11px] font-semibold text-primary">Last used</span>
            )}
          </div>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link to="/forgot-password" onClick={forgotPassword} className="text-xs text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            autoFocus={returningEmailUser}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Logging in...
            </>
          ) : (
            "Log in"
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
