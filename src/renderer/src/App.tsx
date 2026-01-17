import React from 'react'
import { Layout } from './components/Layout'
import { ProcessingOverlay } from './components/ProcessingOverlay'
import { Toaster } from 'sonner';

function App() {
    return (
        <>
            <ProcessingOverlay />
            <Layout />
            <Toaster theme="dark" position="bottom-right" />
        </>
    )
}

export default App
