import { useEffect, useRef } from 'react';
import { ClerkProvider, SignIn, SignUp, useClerk } from '@clerk/react';
import { publishableKeyFromHost } from '@clerk/react/internal';
import { dark } from '@clerk/themes';
import { Switch, Route, useLocation, Router as WouterRouter } from 'wouter';
import { QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import { LeagueBridge } from './league/LeagueBridge';
import { GamePage } from './pages/Game';
import { AuthShell } from './pages/AuthShell';
import { NotFoundPage } from './pages/NotFound';

// REQUIRED — copy verbatim. Resolves the key from window.location.hostname so the
// same build serves multiple Clerk custom domains. Do not inline the env var, leave
// publishableKey undefined, or replace publishableKeyFromHost with anything else.
const clerkPubKey = publishableKeyFromHost(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);

// REQUIRED — copy verbatim. Empty in dev (Clerk hits dev FAPI directly), auto-set
// in prod. Do NOT gate on import.meta.env.PROD / NODE_ENV — the empty dev value
// is intentional, and any branching breaks the prod proxy.
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

// Clerk passes full paths to routerPush/routerReplace, but wouter's
// setLocation prepends the base — strip it to avoid doubling.
function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

if (!clerkPubKey) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env file');
}

const clerkAppearance = {
  theme: dark, // imported object from @clerk/themes; not a string
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "#2ef2e0",
    colorForeground: "#eef3ff",
    colorMutedForeground: "#b9c0d8",
    colorDanger: "#f0607a",
    colorBackground: "#0c0e18",
    colorInput: "#141829",
    colorInputForeground: "#eef3ff",
    colorNeutral: "#b9c0d8",
    fontFamily: "'Manrope', system-ui, sans-serif",
    borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-[#0c0e18] rounded-2xl w-[440px] max-w-full overflow-hidden border border-[#2a2f4d] shadow-[0_30px_90px_-30px_rgba(46,242,224,0.35)]",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-[#eef3ff] font-semibold tracking-wide",
    headerSubtitle: "text-[#b9c0d8]",
    socialButtonsBlockButtonText: "text-[#eef3ff] font-medium",
    formFieldLabel: "text-[#d9def0]",
    footerActionLink: "text-[#2ef2e0] font-semibold",
    footerActionText: "text-[#b9c0d8]",
    dividerText: "text-[#a3aac4]",
    identityPreviewEditButton: "text-[#2ef2e0]",
    formFieldSuccessText: "text-[#8ff9ef]",
    alertText: "text-[#eef3ff]",
    logoBox: "flex justify-center",
    logoImage: "h-12 w-12",
    socialButtonsBlockButton: "border border-[#2a2f4d] bg-[#141829]",
    formButtonPrimary: "bg-[#2ef2e0] text-[#05060b] font-semibold shadow-none",
    formFieldInput: "bg-[#141829] text-[#eef3ff] border border-[#2a2f4d]",
    footerAction: "bg-transparent",
    dividerLine: "bg-[#2a2f4d]",
    alert: "bg-[#2a1220] border border-[#6b2a3c]",
    otpCodeFieldInput: "bg-[#141829] text-[#eef3ff] border border-[#2a2f4d]",
    formFieldRow: "gap-3",
    main: "gap-5",
  },
};

function SignInPage() {
  return (
    <AuthShell>
      {/* path must be the full browser path — Clerk reads window.location.pathname directly */}
      <SignIn routing="path" path={`${basePath}/sign-in`} signUpUrl={`${basePath}/sign-up`} />
    </AuthShell>
  );
}

function SignUpPage() {
  return (
    <AuthShell>
      <SignUp routing="path" path={`${basePath}/sign-up`} signInUrl={`${basePath}/sign-in`} />
    </AuthShell>
  );
}

// Helps user's webview stay up-to-date when the signed-in user changes by invalidating the QueryClient cache.
function ClerkQueryClientCacheInvalidator() {
  const { addListener } = useClerk();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    const unsubscribe = addListener(({ user }) => {
      const userId = user?.id ?? null;
      if (
        prevUserIdRef.current !== undefined &&
        prevUserIdRef.current !== userId
      ) {
        queryClient.clear();
      }
      prevUserIdRef.current = userId;
    });
    return unsubscribe;
  }, [addListener, queryClient]);

  return null;
}

function ClerkProviderWithRoutes() {
  const [, setLocation] = useLocation();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      localization={{
        signIn: {
          start: {
            title: "Sign in to the friends league",
            subtitle: "Free demo credits only. No real money, ever.",
          },
        },
        signUp: {
          start: {
            title: "Join the friends league",
            subtitle: "The Master Admin approves new players. Free demo credits only.",
          },
        },
      }}
      routerPush={(to) => setLocation(stripBase(to))}
      routerReplace={(to) => setLocation(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <ClerkQueryClientCacheInvalidator />
        <LeagueBridge />
        <Switch>
          {/* The game is public: signed-out visitors play solo practice, approved players play the league. */}
          <Route path="/" component={GamePage} />
          {/* REQUIRED — copy "/sign-in/*?" and "/sign-up/*?" verbatim. The /*? optional
              wildcard is the only wouter syntax that matches both the bare URL and Clerk's
              OAuth sub-paths. Not /sign-in, not /sign-in/*, not /sign-in/:rest*. */}
          <Route path="/sign-in/*?" component={SignInPage} />
          <Route path="/sign-up/*?" component={SignUpPage} />
          <Route component={NotFoundPage} />
        </Switch>
      </QueryClientProvider>
    </ClerkProvider>
  );
}

function App() {
  return (
    <WouterRouter base={basePath}>
      <ClerkProviderWithRoutes />
    </WouterRouter>
  );
}

export default App;
