const http = require('http');
const multiparty = require('multiparty');
var server = http.createServer((req, res) =>{
	let form = new multiparty.Form({uploadDir: './upload/'});
	form.parse(req);
	
	//获取表单输入
	form.on('field', (name,price)=>{
		console.log('field', name, price);
	})
	
	form.on('file', (name,file)=>{
		console.log('file', name, file);
	})
	
	form.on('close', function(){
		console.log('传输完毕！');
	})
});

server.listen(8080);
