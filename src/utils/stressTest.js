/**
 * Visual Stress-Testing Suite for Sophia AI Agent
 * Simulates user requests, interruptions, and checks state outcomes.
 */
export async function runStressTests(agent, updateLog) {
  const log = (msg) => {
    console.log(`[Stress Test] ${msg}`);
    updateLog(msg);
  };

  const results = [];
  const runTest = async (name, testFn) => {
    log(`Running: ${name}...`);
    try {
      await testFn();
      log(`  ✅ PASSED: ${name}`);
      results.push({ name, passed: true });
    } catch (err) {
      log(`  ❌ FAILED: ${name} - Error: ${err.message}`);
      results.push({ name, passed: false, error: err.message });
    }
  };

  // 1. Barge-in / Real Interruption Test
  await runTest('Barge-in / Real Interruption Test', async () => {
    agent.resetBooking();
    await new Promise((resolve) => setTimeout(resolve, 300));
    
    log('Simulating User: "Book a hotel in Tokyo"');
    agent.sendMessage('Book a hotel in Tokyo');
    await new Promise((resolve) => setTimeout(resolve, 600)); 
    
    log('Simulating Interruption: "Actually cancel"');
    // Simulate real interruption word during thinking
    agent.sendMessage('Actually cancel'); 
    await new Promise((resolve) => setTimeout(resolve, 300)); 
    
    // Booking state should be reset
    if (agent.bookingState?.bookingType === 'hotel') {
      throw new Error('Agent failed to abort/cancel hotel flow on explicit cancel interruption');
    }
  });

  // 2. Soft Acknowledgement Filtering Test
  await runTest('Soft Acknowledgement Filtering Test', async () => {
    agent.resetBooking();
    await new Promise((resolve) => setTimeout(resolve, 300));
    
    log('Starting Sophia Conversation...');
    agent.startConversation();
    await new Promise((resolve) => setTimeout(resolve, 400));
    
    const isSpeakingBefore = agent.isSpeaking;
    log(`Is Sophia speaking greeting? ${isSpeakingBefore}`);

    log('Simulating User Soft Acknowledgement: "uh-huh"');
    agent.sendMessage('uh-huh');
    await new Promise((resolve) => setTimeout(resolve, 300));
    
    // Sophia should NOT be interrupted
    if (isSpeakingBefore && !agent.isSpeaking && agent.voiceState === 'LISTENING') {
      throw new Error('Agent mistakenly interrupted speaking on soft acknowledgement "uh-huh"');
    }
  });

  // 3. Workflow Memory Recall Test
  await runTest('Workflow Memory Recall Test', async () => {
    agent.resetBooking();
    await new Promise((resolve) => setTimeout(resolve, 300));
    
    log('Simulating User: "Book a hotel in London"');
    agent.sendMessage('Book a hotel in London');
    await new Promise((resolve) => setTimeout(resolve, 600));
    
    if (agent.bookingState?.city !== 'London') {
      throw new Error(`Expected city to be "London", got "${agent.bookingState?.city}"`);
    }
    log(`Retained memory city = ${agent.bookingState?.city}`);
  });

  // 4. Workflow Intent Switching Test
  await runTest('Workflow Intent Switching Test', async () => {
    agent.resetBooking();
    await new Promise((resolve) => setTimeout(resolve, 300));
    
    log('Simulating User: "Book a hotel in Tokyo"');
    agent.sendMessage('Book a hotel in Tokyo');
    await new Promise((resolve) => setTimeout(resolve, 600));
    
    log('Simulating Switch request: "Actually send an email to HR"');
    agent.sendMessage('Actually, send an email to HR');
    await new Promise((resolve) => setTimeout(resolve, 600));
    
    if (agent.bookingState?.bookingType !== 'email') {
      throw new Error(`Expected bookingType to switch to "email", got "${agent.bookingState?.bookingType}"`);
    }
    if (agent.bookingState?.recipient !== 'HR') {
      throw new Error(`Expected email recipient to be "HR", got "${agent.bookingState?.recipient}"`);
    }
  });

  // 5. Language Auto-Switching Test
  await runTest('Language Auto-Switching Test', async () => {
    agent.resetBooking();
    await new Promise((resolve) => setTimeout(resolve, 300));
    
    log('Simulating User speaking Hindi: "नमस्ते सोफिया"');
    // We simulate the onResult callback directly
    agent.sendMessage('नमस्ते सोफिया');
    await new Promise((resolve) => setTimeout(resolve, 600));
    
    if (agent.sttLang !== 'hi-IN') {
      throw new Error(`Expected language to switch to "hi-IN", but it is still "${agent.sttLang}"`);
    }
    log(`Language successfully switched to: ${agent.sttLang}`);
  });

  // 6. Immediate Interruption Verification
  await runTest('Immediate Interruption Verification', async () => {
    agent.resetBooking();
    await new Promise((resolve) => setTimeout(resolve, 300));
    
    log('Starting Sophia Greeting...');
    agent.startConversation();
    await new Promise((resolve) => setTimeout(resolve, 500));
    
    if (!agent.isSpeaking) {
      throw new Error('Sophia should be speaking for this test');
    }

    log('Simulating VAD sound detection (Immediate Interruption)...');
    // In a real environment, useSpeechRecognition calls handleInterruption
    // Here we trigger the mic toggle which should also interrupt
    agent.toggleMic(); 
    await new Promise((resolve) => setTimeout(resolve, 100));
    
    if (agent.isSpeaking) {
      throw new Error('Sophia failed to stop speaking immediately on mic toggle/sound detection');
    }
    log('Sophia stopped speaking immediately.');
  });

  log('Stress Test Suite Completed!');
  return results;
}
