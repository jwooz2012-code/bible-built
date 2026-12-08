import React, { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, Mail, Loader2 } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import AuthLayout from "@/components/AuthLayout";
import PasswordInput from "@/components/auth/PasswordInput";
import SocialSignInButtons from "@/components/auth/SocialSignInButtons";
import { toast } from "@/components/ui/use-toast";
import { safeReturnTo, withReturnTo } from "@/lib/authReturnTo";
import { cleanEmail, clearHandoff, lastSignIn, peekHandoff, rememberSignIn } from "@/lib/signInMemory";

const RESEND_WAIT_SECONDS = 30;

// Registration errors don't carry a stable code, so match the wording.
const looksLikeExistingAccount = (message = "") => /already|exists|registered|in use/i.test(message);

export default function Register() {
  const location = useLocation();
  // Log in hands over what was typed there (the password only in memory, never saved).
  const [handoff] = useState(() => peekHandoff());
  // Log in sends verify: true when the sign-up's email code was never entered.
  const finishingSignUp = !!location.state?.verify && !!location.state?.email;
  const [email, setEmail] = useState(() => location.state?.email || handoff.email || lastSignIn().email || "");
  const [password, setPassword] = useState(() => handoff.password || "");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showOtp, setShowOtp] = useState(finishingSignUp);
  const [otpCode, setOtpCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const verifying = useRef(false);
  const sentNewCode = useRef(false);

  useEffect(() => clearHandoff(), []);

  // Finishing an old sign-up: send a fresh code straight away.
  useEffect(() => {
    if (!finishingSignUp || sentNewCode.current) return;
    sentNewCode.current = true;
    setResendIn(RESEND_WAIT_SECONDS);
    base44.auth.resendOtp(location.state.email).catch(() => setResendIn(0));
  }, [finishingSignUp, location.state]);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const cleaned = cleanEmail(email);
    if (cleaned !== email) setEmail(cleaned);
    try {
      await base44.auth.register({ email: cleaned, password });
      setOtpCode("");
      setShowOtp(true);
      setResendIn(RESEND_WAIT_SECONDS);
    } catch (err) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  // Runs on its own once all 6 digits are typed or pasted.
  const handleVerify = async (code = otpCode) => {
    if (verifying.current || code.length < 6) return;
    verifying.current = true;
    setError("");
    setLoading(true);
    try {
      const result = await base44.auth.verifyOtp({ email, otpCode: code });
      if (result?.access_token) {
        base44.auth.setToken(result.access_token);
      }
      rememberSignIn({ method: "email", email });
      window.location.href = safeReturnTo();
    } catch (err) {
      setError(err.message || "Invalid verification code");
      setOtpCode("");
      verifying.current = false;
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendIn > 0) return;
    setError("");
    setResendIn(RESEND_WAIT_SECONDS);
    try {
      await base44.auth.resendOtp(email);
      toast({
        title: "Code sent",
        description: "Check your email for the new code.",
      });
    } catch (err) {
      setResendIn(0);
      setError(err.message || "Failed to resend code");
    }
  };

  const changeEmail = () => {
    setShowOtp(false);
    setOtpCode("");
    setError("");
  };

  if (showOtp) {
    return (
      <AuthLayout
        icon={Mail}
        title="Verify your email"
        subtitle={`We sent a 6-digit code to ${email}`}
      >
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm" role="alert">
            {error}
          </div>
        )}
        <div className="flex justify-center mb-6">
          <InputOTP
            maxLength={6}
            value={otpCode}
            onChange={setOtpCode}
            onComplete={handleVerify}
            autoFocus
            autoComplete="one-time-code"
            inputMode="numeric"
          >
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
        </div>
        <Button
          className="w-full h-12 font-medium"
          onClick={() => handleVerify()}
          disabled={loading || otpCode.length < 6}
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Verifying...
            </>
          ) : (
            "Verify"
          )}
        </Button>
        <p className="text-center text-sm text-muted-foreground mt-4">
          Didn't receive the code?{" "}
          {resendIn > 0 ? (
            <span>Resend in {resendIn}s</span>
          ) : (
            <button type="button" onClick={handleResend} className="text-primary font-medium hover:underline">
              Resend
            </button>
          )}
        </p>
        <p className="text-center text-sm text-muted-foreground mt-2">
          Wrong email?{" "}
          <button type="button" onClick={changeEmail} className="text-primary font-medium hover:underline">
            Change it
          </button>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={UserPlus}
      title="Create your account"
      subtitle="Sign up to get started"
      footer={
        <>
          Already have an account?{" "}
          <Link to={withReturnTo("/login")} state={{ email: cleanEmail(email) }} className="text-primary font-medium hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <SocialSignInButtons />

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm" role="alert">
          {error}
          {looksLikeExistingAccount(error) && (
            <Link to={withReturnTo("/login")} state={{ email: cleanEmail(email) }} className="block mt-1 text-primary font-medium hover:underline">
              Log in instead
            </Link>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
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
          <Label htmlFor="password">Password</Label>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            autoFocus={!!email && !password}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button type="submit" className="w-full h-12 font-medium" disabled={loading}>
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Creating account...
            </>
          ) : (
            "Create account"
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
