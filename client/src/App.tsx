import { Switch, Route, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import HostDashboard from "@/pages/Host";
import ClientView from "@/pages/Client";
import SessionWorkspace from "@/pages/SessionWorkspace";
import Projector from "@/pages/Projector";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/host/:sessionId" component={SessionWorkspace} />
      <Route path="/host" component={HostDashboard} />
      <Route path="/client" component={ClientView} />
      <Route path="/projector/:sessionId" component={Projector} />
      <Route path="/sessions"><Redirect to="/host" /></Route>
      <Route path="/classes"><Redirect to="/host" /></Route>
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Toaster />
      <Router />
    </QueryClientProvider>
  );
}

export default App;
