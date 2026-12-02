import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useServerAuth } from "@/hooks/use-server-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";

interface LoginModalProps {
  onClose?: () => void;
}

function PasswordInput(props: React.ComponentProps<typeof Input>) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input {...props} type={visible ? "text" : "password"} className="pr-10" />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="absolute right-0 top-1/2 -translate-y-1/2 text-muted-foreground"
        onClick={() => setVisible(current => !current)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-controls={props.id}
        aria-pressed={visible}
        disabled={props.disabled}
        data-testid={`${props.id}-visibility-toggle`}
      >
        {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
      </Button>
    </div>
  );
}

export function LoginModal({ onClose }: LoginModalProps) {
  const { login, register, isLoading, error, isAuthenticated } = useServerAuth();
  const [, setLocation] = useLocation();
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [registerForm, setRegisterForm] = useState({ username: "", password: "", confirmPassword: "" });
  const [activeTab, setActiveTab] = useState("login");
  const [localError, setLocalError] = useState<string | null>(null);

  // Auto-close modal when authenticated
  useEffect(() => {
    if (isAuthenticated) {
      onClose?.();
      setLocation("/host");
    }
  }, [isAuthenticated, onClose, setLocation]);

  // Clear error when switching tabs
  const handleTabChange = (value: string) => {
    setActiveTab(value);
    setLocalError(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    
    // Validate form
    if (!loginForm.username.trim() || !loginForm.password.trim()) {
      setLocalError("Please enter both username and password");
      return;
    }
    
    try {
      await login(loginForm.username, loginForm.password);
      onClose?.();
    } catch (err) {
      // Error is handled by the hook
      void err;
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    
    // Validate form
    if (!registerForm.username.trim() || !registerForm.password.trim()) {
      setLocalError("Please enter both username and password");
      return;
    }
    
    if (registerForm.password !== registerForm.confirmPassword) {
      setLocalError("Passwords do not match");
      return;
    }
    
    if (registerForm.password.length < 12) {
      setLocalError("Use a password with at least 12 characters");
      return;
    }
    
    try {
      // Store credentials before clearing form
      const registeredUsername = registerForm.username;
      const registeredPassword = registerForm.password;
      
      // First register the user
      await register(registeredUsername, registeredPassword);
      
      // Clear the registration form
      setRegisterForm({ username: "", password: "", confirmPassword: "" });
      
      // Then automatically log them in
      await login(registeredUsername, registeredPassword);
      
      // Close the modal on success
      onClose?.();
    } catch (err) {
      // Error is handled by the hook
      void err;
    }
  };

  return (
    <div className="w-full">
      <Card className="w-full border-border/80 bg-card shadow-[0_18px_52px_-36px_hsl(var(--foreground)/.35)]">
        <CardHeader className="pb-5 text-left">
          <div className="mb-3 grid h-11 w-11 place-items-center rounded-lg bg-primary text-primary-foreground">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <CardTitle className="font-display text-xl">Host access</CardTitle>
          <CardDescription>Sign in to manage your recurring sessions.</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={handleTabChange}>
            <TabsList className="grid h-11 w-full grid-cols-2 bg-muted/80">
              <TabsTrigger value="login">Sign in</TabsTrigger>
              <TabsTrigger value="register">Create account</TabsTrigger>
            </TabsList>
            
            <TabsContent value="login" className="space-y-4">
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="login-username">Username</Label>
                  <Input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    value={loginForm.username}
                    onChange={(e) => {
                      setLoginForm({ ...loginForm, username: e.target.value });
                      setLocalError(null);
                    }}
                    required
                    disabled={isLoading}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="login-password">Password</Label>
                  <PasswordInput
                    id="login-password"
                    value={loginForm.password}
                    onChange={(e) => {
                      setLoginForm({ ...loginForm, password: e.target.value });
                      setLocalError(null);
                    }}
                    required
                    disabled={isLoading}
                  />
                </div>
                {(localError || error) && (
                  <Alert variant="destructive" className="mb-4">
                    <AlertDescription className="flex items-center gap-2">
                      <span className="font-semibold">Error:</span>
                      {localError || error}
                    </AlertDescription>
                  </Alert>
                )}
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Sign in
                </Button>
              </form>
            </TabsContent>
            
            <TabsContent value="register" className="space-y-4">
              <form onSubmit={handleRegister} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="register-username">Username</Label>
                  <Input
                    id="register-username"
                    type="text"
                    value={registerForm.username}
                    autoComplete="username"
                    onChange={(e) => setRegisterForm({ ...registerForm, username: e.target.value })}
                    required
                    disabled={isLoading}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="register-password">Password</Label>
                  <PasswordInput
                    id="register-password"
                    minLength={12}
                    autoComplete="new-password"
                    value={registerForm.password}
                    onChange={(e) => setRegisterForm({ ...registerForm, password: e.target.value })}
                    required
                    disabled={isLoading}
                  />
                  <p className="text-xs text-muted-foreground">Use at least 12 characters.</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="register-confirm">Confirm Password</Label>
                  <PasswordInput
                    id="register-confirm"
                    value={registerForm.confirmPassword}
                    onChange={(e) => setRegisterForm({ ...registerForm, confirmPassword: e.target.value })}
                    required
                    disabled={isLoading}
                  />
                </div>
                {(localError || error) && (
                  <Alert variant="destructive" className="mb-4">
                    <AlertDescription className="flex items-center gap-2">
                      <span className="font-semibold">Error:</span>
                      {localError || error}
                    </AlertDescription>
                  </Alert>
                )}
                <Button type="submit" className="w-full" disabled={isLoading}>
                  {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Create account
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
