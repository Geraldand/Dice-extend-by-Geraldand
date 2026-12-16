import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import React, { useContext, useEffect, useState } from "react";

const AudioListenerContext = React.createContext<
  THREE.AudioListener | undefined | null
>(undefined);

export function AudioListenerProvider({
  children,
  volume,
}: {
  children?: React.ReactNode;
  volume: number;
}) {
  const { camera } = useThree();
  const [listener] = useState<THREE.AudioListener | null>(() => {
    try {
      return new THREE.AudioListener();
    } catch {
      return null;
    }
  });

  // Unlock/resume WebAudio context on any user gesture so external & remote rolls stay audible
  useEffect(() => {
    if (!listener) return;
    const resume = () => {
      if (listener.context && listener.context.state === "suspended") {
        listener.context.resume().catch(() => {});
      }
    };
    resume();
    window.addEventListener("pointerdown", resume, { passive: true });
    window.addEventListener("click", resume, { passive: true });
    window.addEventListener("keydown", resume, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("click", resume);
      window.removeEventListener("keydown", resume);
    };
  }, [listener]);

  useEffect(() => {
    if (listener) {
      listener.setMasterVolume(volume);
    }
  }, [listener, volume]);

  useEffect(() => {
    if (listener) {
      camera.add(listener);
      return () => {
        camera.remove(listener);
      };
    }
  }, [camera, listener]);

  return (
    <AudioListenerContext.Provider value={listener}>
      {children}
    </AudioListenerContext.Provider>
  );
}

export function useAudioListener() {
  const context = useContext(AudioListenerContext);
  if (context === undefined) {
    throw new Error(
      "useAudioListener must be used within a AudioListenerProvider"
    );
  }
  return context;
}

AudioListenerProvider.defaultProps = {
  volume: 1,
};
