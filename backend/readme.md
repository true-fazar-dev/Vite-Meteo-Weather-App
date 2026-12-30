# Backend (Redis + Typescript + Express)

This project is built with Express (a lightweight framework for Node.js routing), TypeScript (for strict type safety), and Redis (an in-memory NoSQL key-value database used for lightning-fast caching and rate limiting).

## Structure of the project

```
backend/			        #this is your backend folder 
├── src/			        #this is where your backend project stored in
|   ├── __test__/		        #folder that contain jest testing	
│   ├── config/		        #configuration for our express localhost	
│   ├── controllers/		#logic to run our express request
|   ├── errors/           #Custom error handling for a failed request
|   ├── middleware/       #function that run during request response for error handling
│   ├── redis/		        #redis folder for configuration
│   ├── response-handler/		        #folder that handle response from api end point
│   ├── routes/		        #routes for api end points to use
│   └── app.ts		        #main file to run entire backend app
│   └── schema/		        #folder that consist of zod validation with regex
├── tsconfig.json		    #configuration for typescript development
├── .dockerignore		    #ignore file or folder that will be executed by docker 
├── .env.example		    #example env to setup for the backend 
├── babel.config.js       #configuration of babel for jest testing
├── Dockerfile		        #Step by step to build docker image
├── package-lock.json	    #To ensure consistent installation in different environment
└── package.json		    #file contains the list of dependencies and script
```

## Weather Controller 
```
export const getWeather = async (req:Request,res:Response,next:NextFunction)=>{
      const city = CITY_SCHEMA.safeParse(req.query.location)
      
      if(!city.success){

        const errorMessage = city.error.issues[0]?.message || 'invalid input'

        throw new BadRequestError({message:errorMessage,logging:true})
      }
      
      const location = city.data.toLowerCase()
      const cacheKey = `api/weather?location=${location}`
 
      
      try{
        // Serve from cache to bypass external rate limits and speed up response times     
        if(clientRedis.isReady){
          const findCachedWeather = await clientRedis.get(cacheKey)
            
           if(findCachedWeather != null){
              const parseData = JSON.parse(findCachedWeather)
               
              if(parseData.error){
            
                return res.status(404).json(parseData)
              }
                 
               return ResponseHandler.ok(res,200,'cached weather has been called!',parseData)
            }
        } 
          

      }catch(redisError){
          console.warn('redis cache is unavailable')
      }
                     
        try{
          const getWeather = await fetch(`https://api.openweathermap.org/data/2.5/forecast?q=${location}&appid=${process.env.WEATHER_API_KEY}`)

          if(!getWeather.ok){

              if(clientRedis.isReady){
                await clientRedis.setEx(cacheKey,60,JSON.stringify({error:'wrong weather location'}))
              }
              throw new NotFoundError({message:'city not found',logging:true})
          }

          const weatherData = await getWeather.json()
          // Cache the fresh response for 1 hour to reduce third-party load

          if(clientRedis.isReady){
            await clientRedis.setEx(`api/weather?location=${location}`,3600,JSON.stringify(weatherData))        
          }
     
          ResponseHandler.ok(res,200,'weather has been fetched',weatherData)
        }catch(err){
          next(err)
        }
  }
    


```

## Redis Caching
1. You must use query to get the location that can be city and country for our weather API
2. Check if redis have already stored the weather data inside, if it’s exist then redis should send those weather data and return weather values inside redis
3. if not found then use the api of openweather api
4. then those openweather api result must be stored into redis database, and it must have a time limit in this project it use 3600 seconds or one hour
5. it should return a json values that will be used for our client!

## Redis Negative caching
1. You must use query of a location city that is not exist
2. Check if redis have already stored the weather data inside, if it’s exist then redis should send those weather data and return weather values inside redis
3. if not found then use the api of openweather api
4. then those openweather api result must be stored into redis database, and it must have a time limit in this project it use 60 seconds
5. it should return a json values that will sent error

## Redis Error Handling
The backend implements **graceful degradation** for caching. When Redis experiences an outage or error, the server bypasses the cache and fetches the city's weather forecast from OpenWeatherMap as usual, without interrupting the process.

```
 try{
        // Serve from cache to bypass external rate limits and speed up response times     
        if(clientRedis.isReady){
          const findCachedWeather = await clientRedis.get(cacheKey)
            
           if(findCachedWeather != null){
              const parseData = JSON.parse(findCachedWeather)
               
              if(parseData.error){
            
                return res.status(404).json(parseData)
              }
                 
               return ResponseHandler.ok(res,200,'cached weather has been called!',parseData)
            }
        } 
          

      }catch(redisError){
          console.warn('redis cache is unavailable')
      }
```

```
          if(!getWeather.ok){

              if(clientRedis.isReady){
                await clientRedis.setEx(cacheKey,60,JSON.stringify({error:'wrong weather location'}))
              }
              throw new NotFoundError({message:'city not found',logging:true})
          }
```
## Jest testing

This project uses **Jest** with **supertest** with babel to run unit tests for the Redis caching layer and the `getWeather` controller.

```
import {describe,afterEach,jest,expect,it, afterAll} from '@jest/globals';
import app from '../app';
import supertest from 'supertest'
import { clientRedis } from '../redis/client';

afterAll(async ()=>{
    await clientRedis.quit()
})

afterEach(async ()=>{
    jest.restoreAllMocks()
})

describe('Get /weather?=city - fetch weather app', () => {

    const weather = '/api/weather?location=berlin'

     
    it("should return weather data", async ()=>{
         const response = await supertest(app).get(weather)
         expect(response.status).toBe(200)
         expect(response.body).toBeDefined()  
    })

    it("redis should be ready",async()=>{
         const ping = await clientRedis.ping() 
         expect(clientRedis).toBeDefined()
         expect(ping).toBe('PONG')
         expect(clientRedis.isReady).toBeTruthy()
    })

    it('redis should handle error grace',async ()=>{
        const spy = jest.spyOn(clientRedis,'get').mockRejectedValueOnce(new Error('redis is shutdown'))

        const response = await supertest(app).get(weather)
        
        expect(spy).toHaveBeenCalled()
        expect(response.status).toBe(200)
        expect(response.body).toBeDefined()
    })

    it("should return 429 error rate limiting",async ()=>{
        const requestWeather = 50
        
        for(let i:number = 0;i < requestWeather;i++){
            await supertest(app).get(weather)
        }
        
        const blockedRequest = await supertest(app).get(weather)
        expect(blockedRequest.status).toBe(429)

    })
    

    
});
```
## Input Validation (Zod)

This project uses **Zod** and regular expressions (located in the `schema/` folder) to validate and normalize incoming city queries before querying Redis or the external weather API.

```
import z from "zod";

export const CITY_SCHEMA = 
    z.string()
    .min(2)
    .max(40, 'city name is too long')
    .toLowerCase()
    .regex(/^[^0-9]+\$/, 'city name must not contain any number');
```

**`CITY_SCHEMA`** enforces the following rules:
- **Length:** Must be between 2 and 40 characters.
- **Normalization:** Automatically converts input to lowercase (preventing duplicate cache keys like `Berlin` and `berlin`).
- **Format:** Uses regex to reject city names containing numbers.


then validate and safely parse request with query using location with the defined schema **CITY_SCHEMA** inside the `getWeather` controller

```
export const getWeather = async (req:Request,res:Response,next:NextFunction)=>{
      const city = CITY_SCHEMA.safeParse(req.query.location)
      
      if(!city.success){

        const errorMessage = city.error.issues[0]?.message || 'invalid input'

        throw new BadRequestError({message:errorMessage,logging:true})
      }
      
      const location = city.data.toLowerCase()
      const cacheKey = `api/weather?location=${location}`
```


## Redis Rate Limiting

This features allow our website to have limit of how much request can be used, here’s the code

```
const limiter = rateLimit({
    windowMs:10 * 60 * 1000,
    limit:50,
    standardHeaders:true,  
    ipv6Subnet:56,
    store: new RedisStore({
        sendCommand: (...args: string[]) => clientRedis.sendCommand(args),
    })  
})
```
For this project we want limit by 50 request for 10 minutes, in this I use RedisStore, you can download this at npm library 

## CORS
Cross Origin Resource Sharing is important to allow our backend to be accessed to other, here’s the code:

```
const corsOption = {
    origin:'http://localhost:5173',
    methods:'GET',
    optionsSuccessStatus:200
}
```

**in this CORS setup**
* Origin will only be allowed on our localhost:5173 this is our vite react project in client folder!
* The methods in here I only use GET since controllers of our backend consist of only get for open weather API