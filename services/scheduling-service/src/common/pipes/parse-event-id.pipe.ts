import {BadRequestException,Injectable,PipeTransform} from '@nestjs/common';
import {isUUID} from 'class-validator';
@Injectable()
export class ParseEventIdPipe implements PipeTransform<string,string>{
 transform(value:string){
   if(typeof value==='string'&&value.length<=80&&(isUUID(value)||/^[a-f0-9]{24}$/i.test(value)||/^evt-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)))return value;
   throw new BadRequestException({code:'INVALID_ID',message:'Invalid identifier'});
 }
}
