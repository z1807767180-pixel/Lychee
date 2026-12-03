"""Keep incomplete game responses out of the original React card renderers."""


def game_cards(source, replace):
    source = replace(source, 'let k=await B.json();if(b.current&&C.current===N){if(k.round',
        '''const k=await B.json(),round=k?.round;
        const strings=a=>Array.isArray(a)&&a.every(s=>typeof s==="string");
        if(!strings(k?.filters)||!k.filters.length||typeof k.ready!=="boolean"||round===undefined||
           (round!==null&&(!Number.isSafeInteger(round.id)||round.id===0||
             typeof round.title!=="string"||!round.title.trim()||typeof round.surface!=="string"||!round.surface.trim()||
             !strings(round.hints)||!strings(round.tags)||!Array.isArray(round.turns)||
             !round.turns.every(t=>t&&typeof t.body==="string"&&(t.reply==null||typeof t.reply==="string")))))throw Error();
        if(b.current&&C.current===N){setReadError("");if(k.round''')
    source = replace(source, 'async function q(){let N=++C.current;',
        'const [readError,setReadError]=Ze.useState("");async function q(){let N=++C.current;')
    source = replace(source, 'catch{b.current&&C.current===N&&L(',
        'catch{b.current&&C.current===N&&setReadError(')
    source = replace(source, 'r&&(0,H.jsx)("small",{role:"alert",children:r}),o&&!o.ready',
        '''readError&&H.jsxs("div",{role:"alert",children:["暂时无法读取完整题目。",H.jsx("button",{onClick:q,children:"重新取题"})]}),
        r&&(0,H.jsx)("small",{role:"alert",children:r}),o&&!o.ready''')
    source = replace(source, '!o&&!r&&(0,H.jsx)', '!o&&!r&&!readError&&(0,H.jsx)')
    source = replace(source, 'T.current=null,u(k.round);return',
        'T.current=null;if(ctx.gameMode==="solo")n(k);else u(k.round);return')
    source = replace(source,'back:()=>g(null),exit:t,room:p',
        'back:ctx.gameMode==="solo"?a:()=>g(null),exit:t,room:p')
    source = replace(source, 'measure();const observer=new ResizeObserver(measure);observer.observe(node);',
        '''measure();
        if(typeof ResizeObserver!=="function"){
          window.addEventListener("resize",measure);
          return ()=>window.removeEventListener("resize",measure);
        }
        const observer=new ResizeObserver(measure);observer.observe(node);''')
    reply = 'h("p",null,"主持 · "+(t.reply||"思考中…"))'
    source = replace(source, reply, '''h("p",null,"主持 · "+(t.reply||"思考中…"),
      room==="solo"&&typeof t.reply==="string"&&
      ["主持暂时没答上，请稍后重新提问。","主持未答复，请重新提问。"].includes(t.reply)&&
      h("button",{type:"button",disabled:busy||!!text.trim(),onClick:()=>{setMode(t.mode);setText(t.body)}},"再问一次"))''')
    source = replace(source, 'if(v===version.current){setCard(next);',
        '''if(!next?.id||typeof next.prompt!=="string"||!next.prompt.trim())throw Error();
        if(v===version.current){setCard(next);''')
    source = replace(source, 'if(v===version.current)setResult(response);',
        '''if(typeof response?.answer!=="string"||typeof response.solution!=="string")throw Error();
        if(v===version.current)setResult(response);''')
    team = '(0,ne.jsx)("button",{"aria-pressed":u==="team",onClick:()=>{u!=="team"&&E()}'
    return replace(source, team, 'ctx.gameMode!=="solo"&&'+team)


SOLO_SOUP_PAGE = '''{
        if(ctx.gameMode==="solo"){
          class SoloSoupBoundary extends Ee.Component{
            constructor(props){super(props);this.state={failed:false};}
            static getDerivedStateFromError(){return {failed:true};}
            render(){
              if(!this.state.failed)return this.props.children;
              return h("section",{className:"s8-panel",role:"alert"},
                h("h3",null,"单人海龟汤"),h("p",null,"本局暂时无法显示。可以重新打开，继续原来的题。"),
                h("button",{type:"button",onClick:()=>this.setState({failed:false})},"重新打开本局"));
            }
          }
          page=h(SoloSoupBoundary,null,h(bn,common));
        }else page=h(bn,common);
      }'''
