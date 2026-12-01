import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { createApp } from '../server/index.mjs';

test('JEV 路由、密钥保护、未命中统计和异常隔离', async t => {
  const directory = await mkdtemp(join(tmpdir(),'studio-model-'));
  let answer = {type:'choice',choice:'r0',confidence:0.92};
  let status = 200;
  const request = async (url, options) => {
    if (url === 'https://provider.example/v1/chat/completions') {
      assert.equal(options.headers.Authorization,'Bearer alternate-key');
      const payload=JSON.parse(options.body);
      assert.equal(payload.model,'other-model');
      assert.equal(payload.messages[1].role,'user');
      return Response.json({choices:[{message:{content:'{"choice":"r0","confidence":0.95}'}}]});
    }
    assert.equal(url, 'https://api.b.ai/v1/decisions');
    assert.equal(options.headers.Authorization,'Bearer test-key');
    const payload = JSON.parse(options.body);
    assert.equal(payload.questions.route.type,'choice');
    assert.ok(payload.questions.route.criteria.ignore);
    return Response.json({answers:{route:answer}},{status});
  };
  const server=createApp({}, {directory,request}).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async()=>{server.closeAllConnections(); await new Promise(done=>server.close(done)); await rm(directory,{recursive:true,force:true});});
  const base='http://127.0.0.1:'+server.address().port;
  const api=async(path,body)=> (await fetch(base+'/api/v1/'+path,body && {method:'POST',
    headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify(body)})).json();
  const saved=await api('model',{enabled:true,model:'jev-1.13.0',threshold:0.8,timeout:1000,key:'test-key'});
  assert.equal(saved.hasKey,true);
  assert.equal('key' in await api('model'),false);
  const query={text:'你是不是90后',rules:[{id:'r0',description:'询问年龄'}],record:true};
  assert.equal((await api('decide',query)).id,'r0');
  const manyRules = Array.from({length: 100}, (_, i) => ({
    id: 'r' + i, description: '观众询问年龄时播放对应的回复切片。'.repeat(4)
  }));
  assert.equal((await api('decide', {...query, rules: manyRules})).id, 'r0');
  answer.choice='ignore';
  await api('decide',query); await api('decide',{...query,test:true});
  answer.choice='r0'; answer.confidence=0.2;
  await api('decide',query);
  answer.choice='unlisted'; assert.equal((await api('decide',query)).outcome,'model_error');
  status=429; assert.equal((await api('decide',query)).http,429);
  const [miss]=await api('misses'); assert.equal(miss.hits,2);
  await api('misses/hide',{term:miss.term}); assert.deepEqual(await api('misses'),[]);
  const alternate={...saved,protocol:'chat',endpoint:'https://provider.example/v1/chat/completions',model:'other-model'};
  assert.equal((await api('model',alternate)).hasKey,false);
  assert.equal((await api('decide',query)).outcome,'model_key');
  await api('model',{...alternate,key:'alternate-key'});
  assert.equal((await api('decide',query)).id,'r0');
});
