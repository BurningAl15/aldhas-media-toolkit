import React, { useState } from 'react'
import { Layout } from './components/Layout'
import { ProcessingOverlay } from './components/ProcessingOverlay'
import { SetupDialog } from './components/SetupDialog'
import { Toaster } from 'sonner';

function App() {
    const [showSetup, setShowSetup] = useState(() => {
        try { return localStorage.getItem('aldha-setup-seen-v1') !== 'yes'; } catch { return true; }
    });
    const closeSetup = () => {
        try { localStorage.setItem('aldha-setup-seen-v1', 'yes'); } catch { /* session only */ }
        setShowSetup(false);
    };
    return (
        <>
            <ProcessingOverlay />
            <Layout onOpenSetup={() => setShowSetup(true)} />
            {showSetup && <SetupDialog onClose={closeSetup} />}
            <Toaster theme="dark" position="bottom-right" />
        </>
    )
}

export default App
