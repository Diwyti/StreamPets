'use strict';
(async()=>{for(const name of ['store','resident','bridge','server','customization','delete','emotions']){await require('./'+name+'.test.cjs')();console.log('PASS '+name);}require('./physics.test.cjs');console.log('StreamPets tests passed. No Twitch purchases or chat messages were sent.');})().catch(e=>{console.error('FAIL:',e.stack||e.message);process.exitCode=1});
