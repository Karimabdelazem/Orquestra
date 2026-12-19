import 'reflect-metadata';
import {Controller,Get,Module,Type,ValidationPipe} from '@nestjs/common';
import {NestFactory} from '@nestjs/core';
import {DocumentBuilder,SwaggerModule} from '@nestjs/swagger';
import {RequestTimingInterceptor} from './timing';
import {ports} from '../../shared-contracts/src';
export async function planningApp<T extends {$connect:()=>Promise<void>}>(
 route:'events'|'schedules', db:Type<T>, controllers:Type[], providers:Type[], filter:import('@nestjs/common').ExceptionFilter,
){
 @Controller()
 class Health{@Get('health')health(){return {service:route,status:'ok'};}}
 @Module({controllers:[Health,...controllers],providers:[db,...providers]})
 class App{}
 const app=await NestFactory.create(App,{logger:['error','warn'],abortOnError:false});
 app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true,validationError:{target:false,value:false}}));
 app.useGlobalFilters(filter);
 app.useGlobalInterceptors(new RequestTimingInterceptor());
 SwaggerModule.setup('docs',app,SwaggerModule.createDocument(app,new DocumentBuilder().setTitle('Orquestra / '+route).setVersion('1').addBearerAuth().build()));
 const database=app.get(db);await database.$connect();
 await app.listen(ports[route],'127.0.0.1');
 return {app,database};
}
