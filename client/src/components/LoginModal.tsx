import { useState, useEffect } from "react";
import { useServerAuth } from "@/hooks/use-server-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, ShieldCheck } from "lucide-react";

interface LoginModalProps {
  onClose?: () => void;
}

export function LoginModal({ onClose }: LoginModalProps) {
  const { login, register, isLoading, error, isAuthenticated } = useServerAuth();
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [registerForm, setRegisterForm] = useState({ username: "", password: "", confirmPassword: "" });
  const [activeTab, setActiveTab] = useState("login");
  const [localError, setLocalError] = useState<string | null>(null);

  // Auto-close modal when authenticated
  useEffect(() => {
    console.log('🔍 LoginModal: isAuthenticated =', isAuthenticated);
    if (isAuthenticated) {
      console.log("✅ User authenticated, closing modal");
      onClose?.();
      // Force page reload as fallback
      setTimeout(() => {
        window.location.reload();
      }, 100);
    }
  }, [isAuthenticated, onClose]);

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
      console.error("Login error:", err);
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
      console.error("Registration error:", err);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto w-12 h-12 bg-primary/10 rounded-full flex items-center justify-center mb-4">
            <ShieldCheck className="w-6 h-6 text-primary" />
          </div>
          <CardTitle>AttendSync Host Login</CardTitle>
          <CardDescription>
            Sign in to create and manage attendance sessions
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={handleTabChange}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Login</TabsTrigger>
              <TabsTrigger value="register">Register</TabsTrigger>
            </TabsList>
            
            <TabsContent value="login" className="space-y-4">
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="login-username">Username</Label>
                  <Input
                    id="login-username"
                    type="text"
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
                  <Input
                    id="login-password"
                    type="password"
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
                  Sign In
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
                    onChange={(e) => setRegisterForm({ ...registerForm, username: e.target.value })}
                    required
                    disabled={isLoading}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="register-password">Password</Label>
                  <Input
                    id="register-password"
                    type="password"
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
                  <Input
                    id="register-confirm"
                    type="password"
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
                  Create Account
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
