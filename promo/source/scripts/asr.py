import sys, json, wave, numpy as np, sherpa_onnx
M='/tmp/claude-0/s/256556885447/scratchpad/models/'
w=wave.open(sys.argv[1]); sr=w.getframerate(); a=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(np.float32)/32768
cuts=[0,14.07,26.19,40.46,len(a)/sr]
z=M+'sherpa-onnx-zipformer-ru-2024-09-18/'
g=M+'sherpa-onnx-nemo-ctc-giga-am-russian-2024-10-24/'
recs={'zip':sherpa_onnx.OfflineRecognizer.from_transducer(encoder=z+'encoder.onnx',decoder=z+'decoder.onnx',joiner=z+'joiner.onnx',tokens=z+'tokens.txt',num_threads=4,decoding_method='greedy_search'),
 'giga':sherpa_onnx.OfflineRecognizer.from_nemo_ctc(model=g+'model.int8.onnx',tokens=g+'tokens.txt',num_threads=4)}
out={}
for k,rec in recs.items():
  toks=[];ts=[];txt=[]
  for i in range(len(cuts)-1):
    s0=int(cuts[i]*sr); s1=int(cuts[i+1]*sr)
    s=rec.create_stream(); s.accept_waveform(sr,a[s0:s1]); rec.decode_stream(s)
    toks+=list(s.result.tokens); ts+=[t+cuts[i] for t in s.result.timestamps]; txt.append(s.result.text)
  out[k]={'text':' | '.join(txt),'tokens':toks,'ts':ts}
  print(k.upper()+':',out[k]['text'])
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False)
