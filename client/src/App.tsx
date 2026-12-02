import { useState, useEffect } from "react";
import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import HostDashboard from "@/pages/Host";
import ClientView from "@/pages/Client";
import SessionsPage from "@/pages/Sessions";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import ClassesPage from "@/pages/Classes";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/host" component={HostDashboard} />
      <Route path="/client" component={ClientView} />
      <Route path="/sessions" component={SessionsPage} />
      <Route path="/classes" component={ClassesPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function ThemeToggle() {
  const [isDark, setIsDark] = useState(() => document.documentElement.classList.contains("dark"));

  useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [isDark]);

  return (
    <Button
      variant="ghost"
      size="icon"
      className="fixed bottom-6 right-6 z-[100] w-12 h-12 rounded-full bg-card shadow-2xl border hover:scale-110 transition-transform"
      onClick={() => setIsDark(!isDark)}
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      data-testid="button-theme-toggle"
    >
      {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
    </Button>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeToggle />
      <Toaster />
      <Router />
    </QueryClientProvider>
  );
}

export default App;
