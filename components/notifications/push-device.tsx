"use client";

import { useEffect, useState, useTransition } from "react";
import { getPushPublicKeyAction, removePushDeviceAction, savePushDeviceAction, testPushAction } from "@/app/app/notifications/actions";
import { Button } from "@/components/ui/button";
import { Hint, Row } from "@/components/ui/page";

type DeviceState = "loading" | "unsupported" | "install" | "denied" | "off" | "on";

const isSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

function decodeKey(key: string) {
  const binary = atob(key.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function usesKey(subscription: PushSubscription, key: Uint8Array) {
  const used = subscription.options.applicationServerKey;
  return !used || new Uint8Array(used).every((byte, index) => byte === key[index]);
}

/** Meldet das Gerät beim Browser an und merkt es für die laufende Anmeldung. */
async function connect() {
  const key = decodeKey(await getPushPublicKeyAction());
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  // Nach einem Umzug auf eine neue Datenbank passt der alte Schlüssel nicht mehr.
  if (subscription && !usesKey(subscription, key)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  return savePushDeviceAction(subscription.toJSON());
}

/** Bindet ein schon eingeschaltetes Gerät nach dem nächsten Einloggen wieder an die neue Anmeldung. */
export function PushSync() {
  useEffect(() => {
    if (!isSupported() || Notification.permission !== "granted") return;
    currentSubscription().then((subscription) => (subscription ? connect() : null)).catch(() => undefined);
  }, []);
  return null;
}

async function readState(): Promise<DeviceState> {
  if (!isSupported()) return /iPhone|iPad/.test(navigator.userAgent) ? "install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  return Notification.permission === "granted" && await currentSubscription() ? "on" : "off";
}

export function PushDevice() {
  const [state, setState] = useState<DeviceState>("loading");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    readState().then(setState, () => setState("unsupported"));
  }, []);

  const run = (action: () => Promise<string>) => startTransition(async () => {
    setMessage("");
    const text = await action().catch(() => "Das hat nicht geklappt. Prüfe die Internetverbindung und versuche es noch einmal.");
    setState(await readState());
    setMessage(text);
  });

  const enable = () => run(async () => {
    if (await Notification.requestPermission() !== "granted") return "";
    if (await connect()) return "Eingeschaltet.";
    await (await currentSubscription())?.unsubscribe();
    return "Dieser Browser wird leider nicht unterstützt.";
  });

  const disable = () => run(async () => {
    await removePushDeviceAction();
    await (await currentSubscription())?.unsubscribe();
    return "Ausgeschaltet.";
  });

  const sendTest = () => run(async () => (await testPushAction()
    ? "Test verschickt. Er sollte gleich erscheinen."
    : "Der Test kam nicht durch. Schalte die Mitteilungen aus und wieder ein. Hilft das nicht, erreicht der Server das Internet nicht."));

  return (
    <div className="grid gap-2">
      {state === "loading" ? <Hint>Wird geprüft …</Hint> : null}
      {state === "unsupported" ? <Hint>Hier nicht möglich. Es braucht einen aktuellen Browser und die HTTPS-Adresse von FamilyOS.</Hint> : null}
      {state === "install" ? <Hint>Auf iPhone und iPad geht das nur in der installierten App: in Safari auf „Teilen“ und „Zum Home-Bildschirm“ tippen, FamilyOS von dort öffnen und hier einschalten.</Hint> : null}
      {state === "denied" ? <Hint>Im Browser gesperrt. Erlaube Mitteilungen für FamilyOS in den Einstellungen von Browser oder Handy und lade die Seite neu.</Hint> : null}
      {state === "off" ? <Row title="Ausgeschaltet" detail="Gilt nur für dieses Gerät." end={<Button size="sm" disabled={pending} onClick={enable}>Einschalten</Button>} /> : null}
      {state === "on" ? (
        <Row title="Eingeschaltet" detail="Endet, wenn du dich hier abmeldest." end={<>
          <Button size="sm" variant="secondary" disabled={pending} onClick={sendTest}>Test senden</Button>
          <Button size="sm" variant="ghost" disabled={pending} onClick={disable}>Ausschalten</Button>
        </>} />
      ) : null}
      <p role="status" className="px-1 text-sm text-slate-600">{message}</p>
    </div>
  );
}
